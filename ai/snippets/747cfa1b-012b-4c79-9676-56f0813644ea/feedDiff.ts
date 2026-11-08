/**
 * 外部から取り込む価格表・マスタ（仕入れ価格フィード、相場データ、取引先の商品一覧）の「前回との差分」と「異常の検知」。
 * 追加・変更・削除に分け、桁違い・急変・同じカテゴリ内での外れ値・重複キー・価格の欠損・ファイルの欠け（大量の削除）を見つける。
 * error が 1 件でもあれば blocked（そのまま反映してはいけない）、warning は人が確認して承認する。DB には触れない純粋関数。
 */
export type FeedItem = { /** 商品コードなど、前回と突き合わせる一意なキー。 */ key: string; /** 価格（円の整数）。欠損は null。 */ price: number | null; /** 外れ値の比較に使うまとまり（カテゴリ・メーカーなど）。 */ group?: string };
export type Anomaly = { key: string; kind: 'duplicate_key' | 'invalid_price' | 'jump' | 'outlier' | 'mass_removal'; severity: 'error' | 'warning'; message: string };
export type FeedDiff = {
  added: { key: string; price: number }[];
  changed: { key: string; before: number; after: number; ratio: number }[];
  removed: { key: string; before: number }[];
  unchanged: number;
  anomalies: Anomaly[];
  blocked: boolean;
};
export type FeedOptions = {
  /** 前回比がこの割合を超えたら warning（既定 0.3 = 30%）。 */ maxChangeRatio?: number;
  /** 同じグループ内の外れ値とみなす修正 z スコア（既定 3.5）。 */ outlierZ?: number;
  /** 外れ値の判定に必要なグループの最小件数（既定 5）。 */ minGroup?: number;
  /** 前回の件数に対する削除の割合がこれを超えたら error（既定 0.2。ファイルが途中で切れた疑い）。前回が 10 件未満なら見ない。 */ maxRemovedRatio?: number;
};

const median = (xs: number[]) => { const s = [...xs].sort((a, b) => a - b); const m = s.length >> 1; return s.length % 2 ? s[m]! : (s[m - 1]! + s[m]!) / 2; };

export function diffFeed(previous: ReadonlyMap<string, number>, incoming: readonly FeedItem[], o: FeedOptions = {}): FeedDiff {
  const maxChange = o.maxChangeRatio ?? 0.3, zLimit = o.outlierZ ?? 3.5, minGroup = o.minGroup ?? 5, maxRemoved = o.maxRemovedRatio ?? 0.2;
  const anomalies: Anomaly[] = [];

  // 重複キーは、どちらが正しいか分からないので両方とも取り込み対象から外す
  const seen = new Map<string, number>();
  for (const it of incoming) seen.set(it.key, (seen.get(it.key) ?? 0) + 1);
  const dupKeys = new Set([...seen].filter(([, n]) => n > 1).map(([k]) => k));
  for (const k of dupKeys) anomalies.push({ key: k, kind: 'duplicate_key', severity: 'error', message: `キー ${k} がファイル内に ${seen.get(k)} 回あります` });

  const valid: (FeedItem & { price: number })[] = [];
  for (const it of incoming) {
    if (dupKeys.has(it.key)) continue;
    if (it.price === null || !Number.isSafeInteger(it.price) || it.price <= 0) { anomalies.push({ key: it.key, kind: 'invalid_price', severity: 'error', message: `価格が正しくありません: ${it.price}` }); continue; }
    valid.push(it as FeedItem & { price: number });
  }

  const added: FeedDiff['added'] = [], changed: FeedDiff['changed'] = [];
  let unchanged = 0;
  for (const it of valid) {
    const before = previous.get(it.key);
    if (before === undefined) added.push({ key: it.key, price: it.price });
    else if (before === it.price) unchanged++;
    else {
      const ratio = (it.price - before) / before;
      changed.push({ key: it.key, before, after: it.price, ratio });
      if (Math.abs(ratio) > maxChange) anomalies.push({ key: it.key, kind: 'jump', severity: 'warning', message: `前回 ${before} 円から ${(ratio * 100).toFixed(1)}% 変わっています` });
    }
  }
  // 重複・不正な行は「消えた」のではなく「読めなかった」ので、削除には数えない
  const unreadable = new Set(incoming.filter((i) => !valid.some((v) => v.key === i.key)).map((i) => i.key));
  const present = new Set(valid.map((v) => v.key));
  const removed = [...previous].filter(([k]) => !present.has(k) && !unreadable.has(k)).map(([key, before]) => ({ key, before }));
  if (previous.size >= 10 && removed.length / previous.size > maxRemoved) anomalies.push({ key: '*', kind: 'mass_removal', severity: 'error', message: `前回の ${previous.size} 件のうち ${removed.length} 件が無くなっています（ファイルが途中で切れている可能性）` });

  // 外れ値: 同じグループの価格（対数）の中央値からの離れ具合。新規・変更された行だけを報告する（承認済みの値を毎回指摘しない）
  const touched = new Set([...added.map((a) => a.key), ...changed.map((c) => c.key)]);
  const groups = new Map<string, (FeedItem & { price: number })[]>();
  for (const it of valid) if (it.group) (groups.get(it.group) ?? groups.set(it.group, []).get(it.group)!).push(it);
  for (const [g, items] of groups) {
    if (items.length < minGroup) continue;
    const logs = items.map((i) => Math.log(i.price));
    const med = median(logs);
    let mad = median(logs.map((x) => Math.abs(x - med)));
    let scale = 0.6745 / (mad || 1);
    if (mad === 0) { const meanAd = logs.reduce((s, x) => s + Math.abs(x - med), 0) / logs.length; if (meanAd === 0) continue; mad = meanAd; scale = 1 / (1.253314 * meanAd); }
    for (const it of items) {
      if (!touched.has(it.key)) continue;
      const z = (Math.log(it.price) - med) * scale;
      if (Math.abs(z) > zLimit) anomalies.push({ key: it.key, kind: 'outlier', severity: 'warning', message: `グループ「${g}」の他の商品と比べて価格が大きく外れています（中央値 約${Math.round(Math.exp(med))} 円、この商品 ${it.price} 円）` });
    }
  }
  return { added, changed, removed, unchanged, anomalies, blocked: anomalies.some((a) => a.severity === 'error') };
}
