/**
 * 利用者負担の月額上限（障害福祉サービスなどの 1 割負担と、世帯の区分ごとの月額上限）と、複数の事業所を使うときの上限額管理。
 * - serviceCost: 単位数 × 単価（地域区分ごと、円/単位）で総費用（円、端数は切り捨て）
 * - copayment: 総費用の負担割合（既定 10%、端数切り捨て）と月額上限の小さいほう。給付費 = 総費用 − 利用者負担
 * - manageCap: 複数の事業所の利用者負担の合計が上限を超えるときの、事業所ごとの「管理後の負担額」（上限額管理）。割り振りは order の順に、上限の残りまで
 * - CAP_BY_CATEGORY: 世帯の所得区分ごとの月額上限の例（制度改正で変わる。必ず最新の告示で確認する）
 * 金額は円の整数。単価は 10 以上の小数（例 10.84）も可。
 */
export const CAP_BY_CATEGORY = { welfare: 0, lowIncome: 0, general1: 9300, general2: 37200 } as const; // 生活保護・低所得・一般 1（所得割 16 万円未満）・一般 2
export type Category = keyof typeof CAP_BY_CATEGORY;

const int = (n: number, what: string, min = 0) => { if (!Number.isSafeInteger(n) || n < min) throw new RangeError(`${what} must be an integer >= ${min}`); return n; };

/** 単位数 × 単価（円/単位）。浮動小数の誤差で 1 円ずれないよう、単価を 1/100 円の整数で計算する。 */
export function serviceCost(units: number, unitPrice: number): number {
  int(units, 'units');
  if (!(Number.isFinite(unitPrice) && unitPrice >= 1 && unitPrice <= 100)) throw new RangeError('unitPrice must be between 1 and 100');
  const cents = Math.round(unitPrice * 100);
  if (Math.abs(cents - unitPrice * 100) > 1e-6) throw new RangeError('unitPrice must have at most 2 decimals');
  return Math.floor((units * cents) / 100);
}

export type Copay = { total: number; /** 利用者負担（上限適用後）。 */ copay: number; /** 給付費（公費）。 */ benefit: number; /** 上限で減らした額。 */ capped: number };
export function copayment(total: number, o: { cap: number; ratePct?: number }): Copay {
  int(total, 'total'); int(o.cap, 'cap');
  const rate = o.ratePct ?? 10;
  if (!(Number.isFinite(rate) && rate >= 0 && rate <= 100)) throw new RangeError('ratePct must be 0..100');
  const raw = Math.floor((total * rate) / 100);
  const copay = Math.min(raw, o.cap);
  return { total, copay, benefit: total - copay, capped: raw - copay };
}

export type OfficeCopay = { office: string; /** 事業所ごとに計算した利用者負担（上限適用前）。 */ copay: number };
/**
 * 上限額管理。事業所ごとの負担額の合計が上限以内ならそのまま、超えるなら order（事業所の並び。既定は渡した順）に上限の残りまで負担させ、後ろの事業所は残りを負担する。
 * 結果の合計は min(合計, cap)。事業所ごとの減額分は reduced。
 */
export function manageCap(offices: readonly OfficeCopay[], cap: number, order?: readonly string[]): { total: number; results: { office: string; before: number; after: number; reduced: number }[] } {
  int(cap, 'cap');
  if (offices.length === 0) throw new RangeError('offices is empty');
  const names = offices.map((o) => o.office);
  if (new Set(names).size !== names.length) throw new RangeError('duplicate office');
  const seq = order ?? names;
  if (seq.length !== names.length || seq.some((n) => !names.includes(n)) || new Set(seq).size !== seq.length) throw new RangeError('order must list every office exactly once');
  let left = cap;
  const after = new Map<string, number>();
  for (const name of seq) { const c = int(offices.find((o) => o.office === name)!.copay, 'copay'); const pay = Math.min(c, left); after.set(name, pay); left -= pay; }
  const results = offices.map((o) => ({ office: o.office, before: o.copay, after: after.get(o.office)!, reduced: o.copay - after.get(o.office)! }));
  return { total: results.reduce((s, r) => s + r.after, 0), results };
}
