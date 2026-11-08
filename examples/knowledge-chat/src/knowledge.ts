import type { DatabaseSync } from 'node:sqlite';
import { chunkText } from './lib/chunkText';
import { VectorStore } from './lib/vectorSearch';
import { answerWithSources, type Source } from './lib/rag';
import { scanForInjection, stripInvisible, createCanary, canaryInstruction, checkOutput, stripUnsafeUrls } from './lib/promptInjectionGuard';
import { computeCost, type Pricing, type Usage } from './lib/llmCost';
import { maskPii } from './lib/piiMask';
import { scopedRepo, type Row } from './lib/multiTenant';
import { sqliteTenantAdapter } from './lib/sqliteTenantAdapter';
import { transaction } from './lib/sqliteDb';

/** テキストの配列 → ベクトルの配列(順序どおり)。本番は埋め込み API、テストは決定的な偽物を渡す。 */
export type Embedder = (texts: string[]) => Promise<number[][]>;
export type Llm = (p: { system: string; user: string }) => Promise<{ text: string; usage: Usage }>;
export type Doc = Row & { title: string; body: string; status: 'active' | 'quarantined'; injectionScore: number; createdBy: number; createdAt: string };

export class KnowledgeError extends Error {
  constructor(public readonly code: 'budget_exceeded' | 'not_found' | 'bad_request', message: string) {
    super(message);
    this.name = 'KnowledgeError';
  }
}
export type Limits = { perUserPerDayMicro: number; perTenantPerMonthMicro: number };
export type KnowledgeConfig = { db: DatabaseSync; embed: Embedder; llm: Llm; pricing: Pricing; limits: Limits; allowedHosts: string[]; now?: () => Date };

const jstDay = (d: Date) => new Date(d.getTime() + 9 * 3600_000).toISOString().slice(0, 10);
const toMicro = (cost: number) => Math.ceil(cost * 1_000_000);

export function createKnowledge(cfg: KnowledgeConfig) {
  const { db } = cfg;
  const now = cfg.now ?? (() => new Date());
  const docAdapter = sqliteTenantAdapter<Doc>(db, 'documents', { id: 'id', tenantId: 'tenant_id', title: 'title', body: 'body', status: 'status', injectionScore: 'injection_score', createdBy: 'created_by', createdAt: 'created_at', deletedAt: 'deleted_at' });
  const docs = (tenantId: string) => scopedRepo<Doc>(docAdapter, tenantId, { softDelete: true, now });

  async function addDocument(tenantId: string, userId: number, input: { title: string; text: string }): Promise<Doc> {
    // 不可視文字(ゼロ幅・Unicode タグ文字)は検索にも表示にも不要で、隠し指示の運び屋になる。保存前に除く
    const text = stripInvisible(input.text).trim();
    const title = stripInvisible(input.title).trim();
    if (!text || !title) throw new KnowledgeError('bad_request', 'タイトルと本文は必須です');
    // 取り込む文書は「信頼できない入力」。指示上書きの兆候があれば隔離し、管理者が確認するまで検索・回答に使わない
    const scan = scanForInjection(`${title}\n${text}`);
    const chunks = chunkText(text, { maxChars: 400, overlap: 40 });
    const vectors = await cfg.embed(chunks.map((c) => c.text));
    if (vectors.length !== chunks.length) throw new Error('embedder returned wrong number of vectors');
    const repo = docs(tenantId);
    return transaction(db, () => {
      // transaction は同期関数のみ。repo の Adapter は async だが node:sqlite は同期なので、ここでは直接 SQL で挿入する
      const id = crypto.randomUUID();
      const status = scan.suspicious ? 'quarantined' : 'active';
      db.prepare('INSERT INTO documents (id, tenant_id, title, body, status, injection_score, created_by) VALUES (?, ?, ?, ?, ?, ?, ?)').run(id, repo.tenantId, title, text, status, scan.score, userId);
      chunks.forEach((c, i) => db.prepare('INSERT INTO chunks (id, tenant_id, document_id, ord, text, embedding) VALUES (?, ?, ?, ?, ?, ?)').run(crypto.randomUUID(), repo.tenantId, id, i, c.text, JSON.stringify(vectors[i])));
      return { id, tenantId: repo.tenantId, title, body: text, status, injectionScore: scan.score, createdBy: userId, createdAt: now().toISOString(), deletedAt: null } as Doc;
    });
  }

  type ChunkMeta = { chunkId: string; documentId: string; title: string; text: string };
  /** そのテナントの有効な文書のチャンクだけからベクトル索引を作る(テナント分離は SQL の条件で保証し、検索時の filter でも二重に確認する)。 */
  function loadIndex(tenantId: string): VectorStore<ChunkMeta & { tenantId: string }> {
    const store = new VectorStore<ChunkMeta & { tenantId: string }>();
    const rows = db.prepare(`SELECT c.id, c.document_id, c.text, c.embedding, d.title FROM chunks c JOIN documents d ON d.id = c.document_id
      WHERE c.tenant_id = ? AND d.tenant_id = ? AND d.status = 'active' AND d.deleted_at IS NULL`).all(tenantId, tenantId) as { id: string; document_id: string; text: string; embedding: string; title: string }[];
    for (const r of rows) store.upsert(r.id, JSON.parse(r.embedding) as number[], { chunkId: r.id, documentId: r.document_id, title: r.title, text: r.text, tenantId });
    return store;
  }

  function spentMicro(sql: string, ...args: (string | number)[]): number {
    return Number((db.prepare(sql).get(...args) as { s: number | null }).s ?? 0);
  }
  function assertBudget(tenantId: string, userId: number) {
    const t = now();
    const user = spentMicro('SELECT SUM(cost_micro) AS s FROM qa_log WHERE tenant_id = ? AND user_id = ? AND day = ?', tenantId, userId, jstDay(t));
    if (user >= cfg.limits.perUserPerDayMicro) throw new KnowledgeError('budget_exceeded', '本日の利用上限に達しました');
    const month = spentMicro('SELECT SUM(cost_micro) AS s FROM qa_log WHERE tenant_id = ? AND day >= ?', tenantId, `${jstDay(t).slice(0, 7)}-01`);
    if (month >= cfg.limits.perTenantPerMonthMicro) throw new KnowledgeError('budget_exceeded', '今月の利用上限に達しました。管理者に連絡してください');
  }

  async function ask(tenantId: string, userId: number, question: string) {
    const q = stripInvisible(question).trim();
    if (!q || q.length > 1000) throw new KnowledgeError('bad_request', '質問は1〜1000文字で入力してください');
    assertBudget(tenantId, userId);
    // 外部の LLM へ送る前に個人情報を置換し、回答中のプレースホルダーを戻す
    const masked = maskPii(q);
    const canary = createCanary();
    let usage: Usage = { input_tokens: 0, output_tokens: 0 };
    const index = loadIndex(tenantId);
    const result = await answerWithSources(masked.text, {
      retrieve: async (text) => {
        const [vec] = await cfg.embed([text]);
        const hits = index.searchMmr(vec!, 5, { lambda: 0.7, filter: (m) => m.tenantId === tenantId });
        return hits.filter((h) => h.score > 0.2).map((h): Source => ({ id: h.metadata.chunkId, title: h.metadata.title, text: h.metadata.text }));
      },
      generate: async (p) => {
        const r = await cfg.llm({ system: `${p.system}\n${canaryInstruction(canary)}`, user: p.user });
        usage = r.usage;
        return r.text;
      },
    });
    // 出力検査: システムプロンプトの漏えい・許可外ホストへの画像/リンク(URL に情報を載せて持ち出す手口)
    const check = checkOutput(result.answer, { canary, allowedHosts: cfg.allowedHosts });
    const leaked = check.problems.some((p) => p.includes('識別子'));
    const answer = leaked ? '回答を表示できませんでした。管理者に連絡してください。' : masked.restore(stripUnsafeUrls(result.answer, cfg.allowedHosts));
    const cost = toMicro(computeCost(usage, cfg.pricing));
    db.prepare('INSERT INTO qa_log (tenant_id, user_id, day, question, grounded, flagged, input_tokens, output_tokens, cost_micro) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)')
      .run(tenantId, userId, jstDay(now()), masked.text, result.grounded && !leaked ? 1 : 0, check.problems.length ? check.problems.join(' / ') : null, usage.input_tokens, usage.output_tokens, cost);
    return {
      answer, grounded: result.grounded && !leaked,
      citations: result.cited.map((s) => ({ chunkId: s.id, title: s.title ?? '', excerpt: s.text.slice(0, 120) })),
      refused: result.refused,
      flagged: check.problems.length > 0,
    };
  }

  const usageReport = (tenantId: string, month: string) =>
    db.prepare(`SELECT user_id AS userId, COUNT(*) AS questions, SUM(grounded) AS grounded, SUM(cost_micro) AS costMicro, SUM(input_tokens + output_tokens) AS tokens
      FROM qa_log WHERE tenant_id = ? AND day LIKE ? GROUP BY user_id ORDER BY costMicro DESC`).all(tenantId, `${month}-%`);

  return { docs, addDocument, ask, usageReport };
}
export type Knowledge = ReturnType<typeof createKnowledge>;
