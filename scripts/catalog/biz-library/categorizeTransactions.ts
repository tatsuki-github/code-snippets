/**
 * 入出金明細の自動分類（家計簿・経費・記帳）。摘要（店名・カード明細の文字）をキーワードの規則で費目に分け、
 * 利用者が直した分類を店名ごとに覚えて優先する。全角半角・カナ・大文字小文字・店舗番号の揺れを吸収する。外部ライブラリ不要。
 */
export type Rule = { category: string; keywords: string[]; priority?: number };
export type Tx = { id: string; description: string; amount: number; date?: string };
export type Categorized = Tx & { category: string; source: 'learned' | 'rule' | 'none'; matched?: string };

/** 比較用の正規化: NFKC・小文字・カタカナをひらがなに・空白と記号の除去・数字の並び（店舗番号・伝票番号）を除去 */
export function normalizeDescription(s: string): string {
  return s
    .normalize('NFKC')
    .toLowerCase()
    .replace(/[ァ-ヶ]/g, (c) => String.fromCharCode(c.charCodeAt(0) - 0x60))
    .replace(/[\s\-_/.,*＊・()（）\[\]【】]/g, '')
    .replace(/\d{2,}/g, '') // 店舗番号・日付・伝票番号
    .replace(/(株式会社|有限会社|\(株\)|㈱)/g, '');
}

export class Categorizer {
  private readonly learned = new Map<string, string>();
  constructor(private readonly rules: Rule[], private readonly fallback = '未分類') {
    for (const r of rules) if (r.keywords.some((k) => !normalizeDescription(k))) throw new Error(`キーワードが空になります: ${r.category}`);
  }
  /** 利用者が直した分類を覚える（同じ店名の以後の明細に使う） */
  learn(description: string, category: string): void {
    const key = normalizeDescription(description);
    if (key) this.learned.set(key, category);
  }
  classify(tx: Tx): Categorized {
    const key = normalizeDescription(tx.description);
    const learned = this.learned.get(key);
    if (learned) return { ...tx, category: learned, source: 'learned' };
    let best: { category: string; matched: string; score: number } | null = null;
    for (const r of this.rules) {
      for (const k of r.keywords) {
        const nk = normalizeDescription(k);
        if (key.includes(nk)) {
          const score = (r.priority ?? 0) * 1000 + nk.length; // 優先度 → より長い（具体的な）キーワード
          if (!best || score > best.score) best = { category: r.category, matched: k, score };
        }
      }
    }
    return best ? { ...tx, category: best.category, source: 'rule', matched: best.matched } : { ...tx, category: this.fallback, source: 'none' };
  }
  classifyAll(txs: Tx[]): Categorized[] {
    return txs.map((t) => this.classify(t));
  }
}

/** 費目ごとの合計と件数（金額は収入が正・支出が負のまま足す）。大きい支出順 */
export function summarize(items: Categorized[]): { category: string; total: number; count: number }[] {
  const m = new Map<string, { total: number; count: number }>();
  for (const i of items) {
    const cur = m.get(i.category) ?? { total: 0, count: 0 };
    cur.total += i.amount;
    cur.count++;
    m.set(i.category, cur);
  }
  return [...m].map(([category, v]) => ({ category, ...v })).sort((a, b) => a.total - b.total || (a.category < b.category ? -1 : 1));
}
