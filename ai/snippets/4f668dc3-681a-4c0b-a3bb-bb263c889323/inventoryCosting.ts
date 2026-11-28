/**
 * 棚卸資産の原価計算（先入先出法・移動平均法・総平均法）。受け払いの記録から、払出原価と期末棚卸高を出す。
 * 金額は円の整数。端数は払出原価で丸め（四捨五入）、期末棚卸高は「総額 - 払出原価の合計」で残すので合計が必ず合う。外部ライブラリ不要。
 */
export type Receipt = { type: 'receipt'; qty: number; unitCost: number };
export type Issue = { type: 'issue'; qty: number };
export type Tx = Receipt | Issue;
export type CostingResult = { issues: { qty: number; cost: number }[]; cogs: number; endingQty: number; endingValue: number };
export class CostingError extends Error {}

const checkQty = (q: number, what: string) => {
  if (!Number.isInteger(q) || q <= 0) throw new CostingError(`${what}の数量は 1 以上の整数にしてください`);
};
function normalize(opening: { qty: number; unitCost: number } | undefined, txs: Tx[]): Tx[] {
  const all: Tx[] = opening && opening.qty > 0 ? [{ type: 'receipt', qty: opening.qty, unitCost: opening.unitCost }, ...txs] : txs;
  for (const t of all) {
    checkQty(t.qty, t.type === 'receipt' ? '受入' : '払出');
    if (t.type === 'receipt' && (!Number.isFinite(t.unitCost) || t.unitCost < 0)) throw new CostingError('単価は 0 以上にしてください');
  }
  return all;
}

/** 先入先出法: 古い受入から順に払い出す */
export function fifo(txs: Tx[], opening?: { qty: number; unitCost: number }): CostingResult {
  const layers: { qty: number; unitCost: number }[] = [];
  const issues: { qty: number; cost: number }[] = [];
  for (const t of normalize(opening, txs)) {
    if (t.type === 'receipt') {
      layers.push({ qty: t.qty, unitCost: t.unitCost });
      continue;
    }
    let need = t.qty, cost = 0;
    while (need > 0) {
      const l = layers[0];
      if (!l) throw new CostingError('在庫が足りません（払出が受入を超えています）');
      const use = Math.min(need, l.qty);
      cost += Math.round(use * l.unitCost);
      l.qty -= use;
      need -= use;
      if (l.qty === 0) layers.shift();
    }
    issues.push({ qty: t.qty, cost });
  }
  return finish(issues, layers.reduce((s, l) => s + l.qty, 0), layers.reduce((s, l) => s + Math.round(l.qty * l.unitCost), 0));
}

/** 移動平均法: 受入のたびに平均単価を出し直し、払出は「在庫総額 × 払出数 / 在庫数」 */
export function movingAverage(txs: Tx[], opening?: { qty: number; unitCost: number }): CostingResult {
  let qty = 0, value = 0;
  const issues: { qty: number; cost: number }[] = [];
  for (const t of normalize(opening, txs)) {
    if (t.type === 'receipt') {
      qty += t.qty;
      value += Math.round(t.qty * t.unitCost);
      continue;
    }
    if (t.qty > qty) throw new CostingError('在庫が足りません（払出が受入を超えています）');
    const cost = t.qty === qty ? value : Math.round((value * t.qty) / qty);
    qty -= t.qty;
    value -= cost;
    issues.push({ qty: t.qty, cost });
  }
  return finish(issues, qty, value);
}

/** 総平均法: 期間の総受入額 ÷ 総受入数 を単価として、期間の払出をまとめて評価（払出の順序・時点は問わない） */
export function periodAverage(txs: Tx[], opening?: { qty: number; unitCost: number }): CostingResult {
  const all = normalize(opening, txs);
  const inQty = all.reduce((s, t) => s + (t.type === 'receipt' ? t.qty : 0), 0);
  const inValue = all.reduce((s, t) => s + (t.type === 'receipt' ? Math.round(t.qty * t.unitCost) : 0), 0);
  const outQty = all.reduce((s, t) => s + (t.type === 'issue' ? t.qty : 0), 0);
  if (outQty > inQty) throw new CostingError('在庫が足りません（払出が受入を超えています）');
  let spent = 0;
  const issues = all.filter((t): t is Issue => t.type === 'issue').map((t, i, arr) => {
    // 最後の払出に端数を寄せ、合計が「総額 × 払出数 / 総数」に一致するようにする
    const total = outQty === inQty ? inValue : Math.round((inValue * outQty) / inQty);
    const cost = i === arr.length - 1 ? total - spent : Math.round((total * t.qty) / outQty);
    spent += cost;
    return { qty: t.qty, cost };
  });
  return finish(issues, inQty - outQty, inValue - spent);
}

function finish(issues: { qty: number; cost: number }[], endingQty: number, endingValue: number): CostingResult {
  return { issues, cogs: issues.reduce((s, i) => s + i.cost, 0), endingQty, endingValue };
}
