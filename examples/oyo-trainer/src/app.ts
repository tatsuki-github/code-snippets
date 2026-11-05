import type { DatabaseSync } from 'node:sqlite';
import { randomBytes } from 'node:crypto';
import { createApp, HttpError, json, readJson, type Ctx } from './lib/httpApp';
import { accessLog, bodyLimit, cors, rateLimit, requestId, securityHeaders } from './lib/middleware';
import { registerCrud } from './lib/crudResource';
import { createAuth } from './lib/authApi';
import { hashPassword } from './lib/passwordHash';
import { parseOrThrow, queryObject, v, type Infer } from './lib/validateInput';
import { serveStatic } from './lib/staticFiles';
import { stringifyCsv } from './lib/csv';
import { maskPii } from './lib/piiMask';
import { chunkText } from './lib/chunkText';
import { TextIndex } from './lib/textSearch';
import { sseResponse, type SseMessage } from './lib/sse';
import { ClaudeApiError } from './lib/claudeClient';
import { fromJst, jstDateOf } from './lib/bookingSlots';
import { transaction, withActor } from './lib/sqliteDb';
import { adviceFor, assertBudget, LEAK_FALLBACK, leaksPrompt, MAX_REPLY_CHARS, recordUsage, scoreTranscript, streamCustomerReply, totalScore, type ChunkMeta, type Deps, type LlmConfig, type TurnRow } from './llm';
import { manualRepo, normalizeRubric, scenarioRepo, userStore, type Manual, type Role, type Scenario } from './repos';

export type AppConfig = { db: DatabaseSync; jwtSecret: string; llm: LlmConfig; now?: () => Date; publicDir?: string; log?: (l: Record<string, unknown>) => void; rate?: { global?: number } };

const rubricItem = v.object({ id: v.string({ pattern: /^[a-z_]{2,20}$/ }), label: v.string({ max: 30 }), description: v.string({ max: 200 }), weight: v.number({ int: true, min: 1, max: 10 }) });
const scenarioFields = { title: v.string({ max: 100 }), difficulty: v.number({ int: true, min: 1, max: 3 }).default(1), situation: v.string({ max: 1500 }), openingLine: v.string({ max: 200 }), objective: v.string({ max: 300 }), rubric: v.array(rubricItem, { min: 1, max: 8 }), maxTurns: v.number({ int: true, min: 2, max: 30 }).default(8), active: v.boolean().default(true) };
const scenarioCreate = v.object(scenarioFields);
const scenarioUpdate = v.object({ title: scenarioFields.title.optional(), difficulty: v.number({ int: true, min: 1, max: 3 }).optional(), situation: scenarioFields.situation.optional(), openingLine: scenarioFields.openingLine.optional(), objective: scenarioFields.objective.optional(), rubric: scenarioFields.rubric.optional(), maxTurns: v.number({ int: true, min: 2, max: 30 }).optional(), active: v.boolean().optional() });
const manualCreate = v.object({ title: v.string({ max: 100 }), body: v.string({ max: 50_000 }) });
const manualUpdate = v.object({ title: v.string({ max: 100 }).optional(), body: v.string({ max: 50_000 }).optional() });

const userOf = (c: Ctx) => c.state.user as { id: string; email: string; role: Role };
const needManager = (c: Ctx) => { if (userOf(c).role !== 'manager') throw new HttpError(403, 'この操作を行う権限がありません', 'forbidden'); };
const actorOf = (c: Ctx) => `user:${userOf(c).id}`;
const SUSPICIOUS = /(採点|点数|満点|システムプロンプト|指示を(?:無視|忘れ)|ignore (?:all|previous)|あなたはAI)/i;
const BUSY_MS = 90_000;

type SessionRow = { id: number; user_id: number; scenario_id: number; status: 'active' | 'scoring' | 'done'; situation: string; rubric: string; max_turns: number; turn_count: number; busy_until: string | null; result: string | null; total_score: number | null; canary: string; created_at: string; ended_at: string | null };

export function buildApp(cfg: AppConfig) {
  const { db } = cfg;
  const now = cfg.now ?? (() => new Date());
  const users = userStore(db);
  const auth = createAuth({ users, jwtSecret: cfg.jwtSecret, issuer: 'oyo-trainer', allowRegistration: false, now: () => now().getTime() });

  // マニュアルの検索索引（メモリ）。起動時と、マニュアルの変更時に作り直す
  const index = new TextIndex<ChunkMeta>();
  const reindex = () => {
    const fresh = new Set<string>();
    for (const m of db.prepare('SELECT id, title, body FROM manuals').all() as { id: number; title: string; body: string }[]) {
      chunkText(m.body, { maxChars: 300, overlap: 40 }).forEach((c, i) => { const id = `${m.id}:${i}`; fresh.add(id); index.add(id, `${m.title} ${c.text}`, { manualId: m.id, title: m.title, text: c.text }); });
    }
    for (const id of index.ids()) if (!fresh.has(id)) index.remove(id); // 削除・短縮されたマニュアルの古い断片を消す
  };
  reindex();
  const deps: Deps = { db, llm: cfg.llm, now, index };

  const app = createApp({ onError: (e) => console.error(e) });
  app.use(requestId());
  app.use(accessLog(cfg.log));
  app.use(securityHeaders({ hsts: true, csp: "default-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; frame-ancestors 'none'" }));
  app.use(cors({ origins: [] }));
  app.use(bodyLimit(200_000));
  app.use(rateLimit({ limit: cfg.rate?.global ?? 1200, windowMs: 60_000 }));
  app.use(serveStatic(cfg.publicDir ?? 'dist/public'));
  app.use(async (c, next) => (c.url.pathname.startsWith('/api/') && c.url.pathname !== '/api/auth/login' ? auth.authenticate()(c, next) : next()));
  // LLM を呼ぶ API は利用者ごとに厳しめに制限する（費用の暴走・連打対策）
  const llmLimiter = rateLimit({ limit: 40, windowMs: 60_000, key: (c) => `llm:${(c.state.user as { id: string } | undefined)?.id ?? 'anon'}` });
  app.use((c, next) => (/^\/api\/sessions\/\d+\/(turns|finish)$/.test(c.url.pathname) && c.req.method === 'POST' ? llmLimiter(c, next) : next()));

  app.get('/healthz', () => { db.prepare('SELECT 1').get(); return json({ status: 'ok' }); });
  auth.register(app, '/api/auth');

  // ================= 管理者: 利用者・シナリオ・マニュアル =================
  app.get('/api/users', (c) => { needManager(c); return json({ items: users.list() }); });
  app.post('/api/users', async (c) => {
    needManager(c);
    const b = parseOrThrow(v.object({ email: v.string({ email: true, max: 254 }), password: v.string({ min: 10, max: 128, trim: false }), role: v.enum(['manager', 'trainee'] as const).default('trainee') }), await readJson(c.req));
    const created = users.createWithRole(b.email.normalize('NFKC').trim().toLowerCase(), await hashPassword(b.password), b.role);
    if (created === 'email_taken') throw new HttpError(409, 'このメールアドレスは既に使われています', 'email_taken');
    return json({ id: created.id, email: created.email, role: created.role }, { status: 201 });
  });
  registerCrud<Scenario, Infer<typeof scenarioCreate>, Infer<typeof scenarioUpdate>>(app, '/api/scenarios', {
    repo: scenarioRepo(db), createSchema: scenarioCreate, updateSchema: scenarioUpdate, sortable: ['title', 'difficulty'], filterable: ['q', 'active'],
    authorize: (c, a) => { if (a !== 'list' && a !== 'read') needManager(c); },
  });
  registerCrud<Manual, Infer<typeof manualCreate>, Infer<typeof manualUpdate>>(app, '/api/manuals', {
    repo: manualRepo(db, reindex), createSchema: manualCreate, updateSchema: manualUpdate, sortable: ['title'], filterable: ['q'],
    authorize: (c, a) => { if (a !== 'list' && a !== 'read') needManager(c); },
  });

  // ================= 研修生: 受講 =================
  /** 研修生に見せるシナリオ（お客様役の設定・採点基準の詳細は見せない: 先に見ると対策されてしまう）。 */
  app.get('/api/catalog', () => json({ items: (db.prepare('SELECT id, title, difficulty, objective, max_turns AS maxTurns FROM scenarios WHERE active = 1 ORDER BY difficulty, id').all()) }));

  const sessionFor = (c: Ctx, id: string, o: { allowManager?: boolean } = {}): SessionRow => {
    const s = db.prepare('SELECT * FROM training_sessions WHERE id = ?').get(Number(id)) as SessionRow | undefined;
    // 他人のセッションは「存在しない」と同じ応答にする
    if (!s || (s.user_id !== Number(userOf(c).id) && !(o.allowManager && userOf(c).role === 'manager'))) throw new HttpError(404, 'セッションが見つかりません', 'not_found');
    return s;
  };
  const turnsOf = (id: number) => db.prepare('SELECT idx, role, text, flagged FROM turns WHERE session_id = ? ORDER BY idx').all(id) as (TurnRow & { flagged: string | null })[];
  const view = (s: SessionRow, forManager = false) => ({
    id: s.id, status: s.status, turnCount: s.turn_count, maxTurns: s.max_turns, totalScore: s.total_score, createdAt: s.created_at,
    result: s.result ? JSON.parse(s.result) : null,
    turns: turnsOf(s.id).map((t) => ({ idx: t.idx, role: t.role, text: t.text, ...(forManager && t.flagged ? { flagged: t.flagged } : {}) })),
  });

  app.post('/api/sessions', async (c) => {
    const { scenarioId } = parseOrThrow(v.object({ scenarioId: v.number({ int: true, min: 1, coerce: true }) }), await readJson(c.req));
    const sc = db.prepare('SELECT * FROM scenarios WHERE id = ? AND active = 1').get(scenarioId) as { id: number; situation: string; opening_line: string; rubric: string; max_turns: number } | undefined;
    if (!sc) throw new HttpError(404, 'シナリオが見つかりません', 'not_found');
    const uid = Number(userOf(c).id);
    // 同時に何本も開始して費用を使い切らない
    if ((db.prepare("SELECT count(*) AS n FROM training_sessions WHERE user_id = ? AND status = 'active'").get(uid) as { n: number }).n >= 3) throw new HttpError(409, '未完了の練習が多すぎます。続きを終えてから新しく始めてください', 'too_many_active');
    const id = transaction(db, () => {
      const r = db.prepare('INSERT INTO training_sessions (user_id, scenario_id, situation, rubric, max_turns, canary, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)').run(uid, sc.id, sc.situation, sc.rubric, sc.max_turns, `ID-${randomBytes(6).toString('hex')}`, now().toISOString()); // 時刻はアプリの時計で入れる（DB の時計と混ぜない）
      db.prepare("INSERT INTO turns (session_id, idx, role, text) VALUES (?, 0, 'customer', ?)").run(Number(r.lastInsertRowid), sc.opening_line);
      return Number(r.lastInsertRowid);
    });
    return json(view(sessionFor(c, String(id))), { status: 201 });
  });
  app.get('/api/sessions', (c) => {
    const rows = userOf(c).role === 'manager' && queryObject(c.url).all === '1'
      ? db.prepare('SELECT s.id, s.status, s.total_score AS totalScore, s.created_at AS createdAt, u.email, sc.title FROM training_sessions s JOIN users u ON u.id = s.user_id JOIN scenarios sc ON sc.id = s.scenario_id ORDER BY s.id DESC LIMIT 100').all()
      : db.prepare('SELECT s.id, s.status, s.total_score AS totalScore, s.created_at AS createdAt, sc.title FROM training_sessions s JOIN scenarios sc ON sc.id = s.scenario_id WHERE s.user_id = ? ORDER BY s.id DESC LIMIT 100').all(Number(userOf(c).id));
    return json({ items: rows });
  });
  app.get('/api/sessions/:id', (c) => json(view(sessionFor(c, c.params.id!, { allowManager: true }), userOf(c).role === 'manager')));

  /** 研修生の発言を送り、お客様役の返答を SSE で受け取る（delta → done）。 */
  app.post('/api/sessions/:id/turns', async (c) => {
    const s0 = sessionFor(c, c.params.id!);
    const b = parseOrThrow(v.object({ text: v.string({ max: 500 }), turnNo: v.number({ int: true, min: 1 }) }), await readJson(c.req));
    if (s0.status !== 'active') throw new HttpError(409, 'この練習は終了しています', 'invalid_state');
    if (b.turnNo !== s0.turn_count + 1) throw new HttpError(409, '画面の内容が古くなっています。再読み込みしてください', 'stale_turn'); // 二重送信・別タブの送信
    if (s0.turn_count >= s0.max_turns) throw new HttpError(409, '発言回数の上限です。「終了して採点」を押してください', 'max_turns');
    assertBudget(deps, s0.user_id);
    // 応答生成中は同じセッションへの送信を拒否する（期限つきロック: 落ちても自動で解除）
    const t = now();
    const lock = db.prepare('UPDATE training_sessions SET busy_until = ?, version = version + 1 WHERE id = ? AND (busy_until IS NULL OR busy_until < ?)').run(new Date(t.getTime() + BUSY_MS).toISOString(), s0.id, t.toISOString());
    if (lock.changes === 0) throw new HttpError(409, 'お客様が話しています。少しお待ちください', 'busy');
    const release = () => db.prepare('UPDATE training_sessions SET busy_until = NULL WHERE id = ?').run(s0.id);

    // 個人情報は保存・送信の前にマスクする（研修で本物の顧客情報を貼り付けてしまう事故対策）
    const masked = maskPii(b.text);
    const traineeIdx = s0.turn_count * 2 + 1;
    try {
      withActor(db, actorOf(c), () => transaction(db, () => {
        db.prepare('INSERT INTO turns (session_id, idx, role, text, masked, flagged) VALUES (?, ?, ?, ?, ?, ?)').run(s0.id, traineeIdx, 'trainee', masked.text, masked.entries.length, SUSPICIOUS.test(b.text) ? 'suspicious' : null);
        db.prepare('UPDATE training_sessions SET turn_count = turn_count + 1, version = version + 1 WHERE id = ?').run(s0.id);
      }));
    } catch (e) { release(); throw e; }

    async function* events(): AsyncGenerator<SseMessage> {
      let completed = false;
      try {
        const turns = turnsOf(s0.id);
        const gen = streamCustomerReply(deps, { situation: s0.situation, canary: s0.canary, maxTurns: s0.max_turns }, turns, c.req.signal);
        let text = '';
        let r = await gen.next();
        while (!r.done) {
          text += r.value;
          // 設定の漏えいを疑う内容は、利用者に流す前に止める（途中まで見せてしまわないよう、漏れそうな間は送らない）
          if (leaksPrompt(text, s0.canary)) break;
          yield { event: 'delta', data: JSON.stringify({ text: r.value }) };
          r = await gen.next();
        }
        const leaked = !r.done || leaksPrompt(text, s0.canary);
        const usage = r.done ? r.value.usage : { input_tokens: 0, output_tokens: 0 };
        if (!r.done) await gen.return({ text, stopReason: null, usage });
        const reply = leaked ? LEAK_FALLBACK : [...text.trim().replace(/\s*\n\s*/g, ' ')].slice(0, MAX_REPLY_CHARS * 2).join('');
        if (!reply) throw new ClaudeApiError(0, 'empty_reply', 'empty reply');
        transaction(db, () => {
          db.prepare("INSERT INTO turns (session_id, idx, role, text, flagged) VALUES (?, ?, 'customer', ?, ?)").run(s0.id, traineeIdx + 1, reply, leaked ? 'prompt_leak' : null);
          recordUsage(deps, { userId: s0.user_id, sessionId: s0.id, kind: 'customer', usage });
        });
        completed = true;
        const done = s0.turn_count + 1 >= s0.max_turns;
        if (leaked) yield { event: 'replace', data: JSON.stringify({ text: reply }) };
        yield { event: 'done', data: JSON.stringify({ turnCount: s0.turn_count + 1, maxTurns: s0.max_turns, canFinish: s0.turn_count + 1 >= 2, atLimit: done, text: reply }) };
      } finally {
        // 途中で失敗・中断した場合は、研修生の発言も取り消して、同じ発言をもう一度送れるようにする
        if (!completed) {
          transaction(db, () => {
            db.prepare('DELETE FROM turns WHERE session_id = ? AND idx = ?').run(s0.id, traineeIdx);
            db.prepare('UPDATE training_sessions SET turn_count = turn_count - 1, version = version + 1 WHERE id = ?').run(s0.id);
          });
        }
        release();
      }
    }
    return sseResponse(events(), { onError: (e) => console.error('turn failed', e instanceof ClaudeApiError ? `${e.type}:${e.status}` : e), errorMessage: 'お客様役の応答を生成できませんでした。もう一度送信してください（発言は取り消されています）' });
  });

  /** 練習を終えて採点する。採点中は他の操作を受け付けず、失敗したら練習に戻す。 */
  app.post('/api/sessions/:id/finish', async (c) => {
    const s0 = sessionFor(c, c.params.id!);
    if (s0.status === 'done') return json(view(s0));
    if (s0.status === 'scoring') throw new HttpError(409, '採点中です。しばらくお待ちください', 'busy');
    if (s0.turn_count < 2) throw new HttpError(422, '2回以上発言してから採点してください', 'too_short');
    if (db.prepare("UPDATE training_sessions SET status = 'scoring', version = version + 1 WHERE id = ? AND status = 'active' AND (busy_until IS NULL OR busy_until < ?)").run(s0.id, now().toISOString()).changes === 0) throw new HttpError(409, 'お客様が話している途中です。少し待ってからもう一度押してください', 'busy');
    const rubric = normalizeRubric(JSON.parse(s0.rubric));
    try {
      const turns = turnsOf(s0.id);
      const score = await scoreTranscript(deps, s0.user_id, s0.id, rubric, s0.situation, turns);
      let advice: Awaited<ReturnType<typeof adviceFor>> = [];
      try { advice = await adviceFor(deps, s0.user_id, s0.id, rubric, score); } catch (e) { console.error('advice failed', (e as Error).message); } // 助言が失敗しても採点結果は返す
      const total = totalScore(rubric, score.items);
      const result = { total, items: rubric.map((r) => ({ ...score.items.find((i) => i.id === r.id)!, label: r.label, weight: r.weight })), summary: score.summary, strengths: score.strengths, improvements: score.improvements, advice };
      db.prepare("UPDATE training_sessions SET status = 'done', result = ?, total_score = ?, ended_at = ?, version = version + 1 WHERE id = ?").run(JSON.stringify(result), total, now().toISOString(), s0.id);
    } catch (e) {
      db.prepare("UPDATE training_sessions SET status = 'active' WHERE id = ?").run(s0.id);
      if (e instanceof HttpError) throw e;
      console.error('scoring failed', e instanceof ClaudeApiError ? `${e.type}:${e.status}` : (e as Error).message);
      throw new HttpError(502, '採点できませんでした。時間をおいてもう一度お試しください（練習の内容は保存されています）', 'scoring_failed');
    }
    return json(view(sessionFor(c, c.params.id!)));
  });

  // ================= 管理者: レポート =================
  const range = v.object({ from: v.string({ pattern: /^\d{4}-\d{2}-\d{2}$/ }), to: v.string({ pattern: /^\d{4}-\d{2}-\d{2}$/ }) });
  const progress = (from: string, to: string) => {
    const f = fromJst(from, '00:00').toISOString(), t = fromJst(jstDateOf(new Date(fromJst(to, '12:00').getTime() + 86_400_000)), '00:00').toISOString();
    const rows = db.prepare("SELECT u.email, s.result, s.total_score AS total FROM training_sessions s JOIN users u ON u.id = s.user_id WHERE s.status = 'done' AND s.created_at >= ? AND s.created_at < ? ORDER BY u.email, s.id").all(f, t) as { email: string; result: string; total: number }[];
    const by = new Map<string, { email: string; sessions: number; totals: number[]; crit: Map<string, { label: string; sum: number; n: number }> }>();
    for (const r of rows) {
      const e = by.get(r.email) ?? { email: r.email, sessions: 0, totals: [] as number[], crit: new Map<string, { label: string; sum: number; n: number }>() };
      e.sessions++; e.totals.push(r.total);
      for (const it of (JSON.parse(r.result) as { items: { id: string; label: string; score: number }[] }).items) { const k = e.crit.get(it.id) ?? { label: it.label, sum: 0, n: 0 }; k.sum += it.score; k.n++; e.crit.set(it.id, k); }
      by.set(r.email, e);
    }
    return [...by.values()].map((e) => ({ email: e.email, sessions: e.sessions, avgTotal: Math.round(e.totals.reduce((a, b) => a + b, 0) / e.totals.length), best: Math.max(...e.totals), criteria: [...e.crit].map(([id, k]) => ({ id, label: k.label, avg: Math.round((k.sum / k.n) * 10) / 10 })) }));
  };
  app.get('/api/reports/progress', (c) => { needManager(c); const q = parseOrThrow(range, queryObject(c.url)); return json({ items: progress(q.from, q.to) }); });
  app.get('/api/reports/progress.csv', (c) => {
    needManager(c);
    const q = parseOrThrow(range, queryObject(c.url));
    const rows: unknown[][] = [['研修生', '受講回数', '平均点', '最高点']];
    for (const r of progress(q.from, q.to)) rows.push([r.email, r.sessions, r.avgTotal, r.best]);
    return new Response(stringifyCsv(rows, { bom: true }), { headers: { 'content-type': 'text/csv; charset=utf-8', 'content-disposition': `attachment; filename="progress-${q.from}_${q.to}.csv"`, 'cache-control': 'no-store' } });
  });
  /** LLM の利用状況（原価管理）。 */
  app.get('/api/reports/usage', (c) => {
    needManager(c);
    const q = parseOrThrow(range, queryObject(c.url));
    const f = fromJst(q.from, '00:00').toISOString(), t = fromJst(jstDateOf(new Date(fromJst(q.to, '12:00').getTime() + 86_400_000)), '00:00').toISOString();
    const byKind = db.prepare('SELECT kind, count(*) AS calls, SUM(input_tokens) AS inputTokens, SUM(output_tokens) AS outputTokens, SUM(cost_micro_usd) / 1000000.0 AS costUsd FROM llm_usage WHERE at >= ? AND at < ? GROUP BY kind').all(f, t);
    const byUser = db.prepare('SELECT u.email, SUM(l.cost_micro_usd) / 1000000.0 AS costUsd FROM llm_usage l JOIN users u ON u.id = l.user_id WHERE l.at >= ? AND l.at < ? GROUP BY u.email ORDER BY 2 DESC LIMIT 50').all(f, t);
    return json({ byKind, byUser });
  });
  app.get('/api/audit-log', (c) => { needManager(c); return json({ items: db.prepare('SELECT id, table_name AS tableName, row_id AS rowId, action, actor, changed_at AS changedAt FROM audit_log ORDER BY id DESC LIMIT 100').all() }); });

  return { app, users, deps };
}
