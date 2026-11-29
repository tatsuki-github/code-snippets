/**
 * RFM 分析（顧客ランク付け）: 最終購入からの日数（Recency）・購入回数（Frequency）・購入金額（Monetary）を、顧客どうしの順位で 1〜5 点に分け、
 * セグメント（優良・安定・新規・見込み・離反の恐れ・休眠・要フォロー）に振り分ける。外部ライブラリ不要。
 * 点数は、全体での順位の割合（同値は中央順位）を 5 等分した値。R は最近買った人ほど高得点。顧客が 1 人なら全項目 3 点。
 */
export class RfmError extends Error {}
const fail = (m: string): never => { throw new RfmError(m); };

export type Customer = { id: string; /** 最終購入日 YYYY-MM-DD。 */ lastPurchase: string; frequency: number; monetary: number };
export type RfmSegment = 'champion' | 'loyal' | 'new' | 'potential' | 'at-risk' | 'hibernating' | 'needs-attention';
export type RfmRow = { id: string; recencyDays: number; r: number; f: number; m: number; score: string; segment: RfmSegment };

const DAY = 86_400_000;
const utc = (iso: string): number => {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso);
  const t = m ? Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3])) : NaN;
  return Number.isNaN(t) || new Date(t).toISOString().slice(0, 10) !== iso ? fail(`日付は実在する YYYY-MM-DD で指定してください: ${iso}`) : t;
};

/** 値の大きいほど高得点（1〜5）。同値は中央順位。 */
function quintileScores(values: readonly number[]): number[] {
  const n = values.length;
  return values.map((v) => {
    const below = values.filter((x) => x < v).length;
    const equal = values.filter((x) => x === v).length;
    return Math.min(5, Math.floor(((below + equal / 2) / n) * 5) + 1);
  });
}

function segmentOf(r: number, f: number, m: number): RfmSegment {
  if (r >= 4 && f >= 4 && m >= 4) return 'champion';
  if (r >= 3 && f >= 4) return 'loyal';
  if (r === 5 && f === 1) return 'new';
  if (r >= 4 && f >= 2 && f <= 3) return 'potential';
  if (r <= 2 && f >= 3) return 'at-risk';
  if (r <= 2 && f <= 2) return 'hibernating';
  return 'needs-attention';
}

export function rfmAnalysis(customers: readonly Customer[], asOf: string): RfmRow[] {
  const now = utc(asOf);
  const ids = new Set<string>();
  for (const c of customers) {
    if (!c.id || ids.has(c.id)) fail(`顧客 ID が空か重複しています: ${c.id}`);
    ids.add(c.id);
    if (utc(c.lastPurchase) > now) fail(`最終購入日が基準日より後です: ${c.id}`);
    if (!Number.isInteger(c.frequency) || c.frequency < 0 || !Number.isFinite(c.monetary) || c.monetary < 0) fail(`購入回数と金額は 0 以上で指定してください: ${c.id}`);
  }
  const days = customers.map((c) => Math.round((now - utc(c.lastPurchase)) / DAY));
  const r = quintileScores(days.map((d) => -d));
  const f = quintileScores(customers.map((c) => c.frequency));
  const m = quintileScores(customers.map((c) => c.monetary));
  return customers.map((c, i) => ({ id: c.id, recencyDays: days[i]!, r: r[i]!, f: f[i]!, m: m[i]!, score: `${r[i]}${f[i]}${m[i]}`, segment: segmentOf(r[i]!, f[i]!, m[i]!) }));
}
