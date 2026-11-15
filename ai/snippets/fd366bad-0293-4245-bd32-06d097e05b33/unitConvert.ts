// 単位の換算（長さ・質量・時間・面積・体積・速度・温度・圧力・エネルギー・仕事率・力・データ量・角度・周波数、日本の尺貫法）と、通貨の金額の換算（10 進の正確な計算・ISO 4217 の小数桁・丸めの種類）。

export type Dimension = 'length' | 'mass' | 'time' | 'area' | 'volume' | 'speed' | 'temperature' | 'pressure' | 'energy' | 'power' | 'force' | 'data' | 'angle' | 'frequency';
interface Unit {
  dim: Dimension;
  /** 基準単位（その次元の SI など）に直す係数。温度は scale / offset を使う。 */
  f: number;
  /** 温度: 基準（ケルビン）= (値 + offset) × f。 */
  offset?: number;
  names: string[];
}
const U: Unit[] = [];
const add = (dim: Dimension, f: number, ...names: string[]) => U.push({ dim, f, names });
// ---- 長さ（m）
add('length', 1, 'm', 'meter', 'metre', 'メートル'); add('length', 1e3, 'km', 'kilometer', 'キロメートル'); add('length', 1e-2, 'cm', 'centimeter', 'センチメートル'); add('length', 1e-3, 'mm', 'millimeter', 'ミリメートル');
add('length', 1e-6, 'um', 'μm', 'µm', 'micrometer'); add('length', 1e-9, 'nm', 'nanometer'); add('length', 1609.344, 'mi', 'mile', 'miles', 'マイル'); add('length', 0.9144, 'yd', 'yard', 'yards', 'ヤード'); add('length', 0.3048, 'ft', 'foot', 'feet', 'フィート');
add('length', 0.0254, 'in', 'inch', 'inches', 'インチ'); add('length', 1852, 'nmi', 'nauticalmile', '海里'); add('length', 10 / 33, 'shaku', '尺'); add('length', 1 / 33, 'sun', '寸'); add('length', 20 / 11, 'ken', '間'); add('length', 3927.2727272727275, 'ri', '里'); add('length', 1e-10, 'angstrom', 'Å');
// ---- 質量（kg）
add('mass', 1, 'kg', 'kilogram', 'キログラム'); add('mass', 1e-3, 'g', 'gram', 'グラム'); add('mass', 1e-6, 'mg', 'milligram', 'ミリグラム'); add('mass', 1e3, 't', 'tonne', 'metricton', 'トン'); add('mass', 0.45359237, 'lb', 'lbs', 'pound', 'pounds', 'ポンド');
add('mass', 0.028349523125, 'oz', 'ounce', 'ounces', 'オンス'); add('mass', 907.18474, 'shortton'); add('mass', 3.75, 'kan', '貫'); add('mass', 3.75e-3, 'momme', '匁'); add('mass', 0.6, 'kin', '斤'); add('mass', 2e-4, 'carat', 'ct', 'カラット');
// ---- 時間（s）
add('time', 1, 's', 'sec', 'second', 'seconds', '秒'); add('time', 1e-3, 'ms', 'millisecond'); add('time', 1e-6, 'us', 'μs', 'µs', 'microsecond'); add('time', 1e-9, 'ns', 'nanosecond'); add('time', 60, 'min', 'minute', 'minutes', '分'); add('time', 3600, 'h', 'hr', 'hour', 'hours', '時間');
add('time', 86400, 'd', 'day', 'days', '日'); add('time', 604800, 'week', 'weeks', '週'); add('time', 31557600, 'year', 'years', 'yr', '年'); // 年 = ユリウス年（365.25 日）
// ---- 面積（m²）
add('area', 1, 'm2', 'm²', '平方メートル'); add('area', 1e6, 'km2', 'km²'); add('area', 1e-4, 'cm2', 'cm²'); add('area', 1e4, 'ha', 'hectare', 'ヘクタール'); add('area', 4046.8564224, 'acre', 'acres', 'エーカー'); add('area', 0.09290304, 'ft2', 'ft²', 'sqft');
add('area', 400 / 121, 'tsubo', '坪'); add('area', 100, 'are', 'アール'); // ---- 体積（L）
add('volume', 1, 'L', 'l', 'liter', 'litre', 'リットル'); add('volume', 1e-3, 'mL', 'ml', 'milliliter', 'ミリリットル'); add('volume', 0.1, 'dL', 'dl', 'deciliter', 'デシリットル'); add('volume', 1e3, 'm3', 'm³', 'cubicmeter'); add('volume', 1e-3, 'cm3', 'cm³', 'cc');
add('volume', 3.785411784, 'gal', 'gallon', 'usgal', 'ガロン'); add('volume', 4.54609, 'impgal'); add('volume', 0.946352946, 'qt', 'quart'); add('volume', 0.473176473, 'pt', 'uspint'); add('volume', 0.2365882365, 'cup', 'uscup');
add('volume', 0.0295735295625, 'floz', 'usfloz'); add('volume', 0.01478676478125, 'tbsp', 'tablespoon', '大さじ'); add('volume', 0.00492892159375, 'tsp', 'teaspoon', '小さじ'); add('volume', 2401 / 1331, 'sho', '升'); add('volume', 2401 / 13310, 'go', '合'); // 計量法: 1 升 = 2401/1331 L
// ---- 速度（m/s）
add('speed', 1, 'm/s', 'mps'); add('speed', 1 / 3.6, 'km/h', 'kmh', 'kph', 'キロ毎時'); add('speed', 0.44704, 'mph', 'mi/h'); add('speed', 1852 / 3600, 'kn', 'knot', 'knots', 'ノット'); add('speed', 0.3048, 'ft/s', 'fps'); add('speed', 299792458, 'c');
// ---- 圧力（Pa）
add('pressure', 1, 'Pa', 'pascal', 'パスカル'); add('pressure', 1e3, 'kPa'); add('pressure', 1e6, 'MPa'); add('pressure', 1e2, 'hPa', 'hectopascal', 'ヘクトパスカル'); add('pressure', 1e5, 'bar'); add('pressure', 101325, 'atm');
add('pressure', 6894.757293168361, 'psi'); add('pressure', 133.322387415, 'mmHg'); add('pressure', 101325 / 760, 'Torr', 'torr');
// ---- エネルギー（J）
add('energy', 1, 'J', 'joule', 'ジュール'); add('energy', 1e3, 'kJ'); add('energy', 1e6, 'MJ'); add('energy', 4.184, 'cal', 'calorie'); add('energy', 4184, 'kcal', 'kilocalorie', 'キロカロリー'); add('energy', 3600, 'Wh'); add('energy', 3.6e6, 'kWh', 'キロワット時');
add('energy', 1.602176634e-19, 'eV'); add('energy', 1055.056, 'BTU', 'btu'); // ISO の定義（1055.056 J）。国際蒸気表の BTU（1055.05585 J）とは 1.4e-7 の差
// ---- 仕事率（W）・力（N）
add('power', 1, 'W', 'watt', 'ワット'); add('power', 1e3, 'kW', 'kilowatt', 'キロワット'); add('power', 1e6, 'MW'); add('power', 745.6998715822702, 'hp', 'horsepower'); add('power', 735.49875, 'PS', '馬力'); // 日本の「馬力」は仏馬力（PS = 735.49875 W）。英馬力（hp = 745.7 W）とは別
add('force', 1, 'N', 'newton', 'ニュートン'); add('force', 1e3, 'kN'); add('force', 9.80665, 'kgf'); add('force', 4.4482216152605, 'lbf');
// ---- データ量（bit を基準にせず B を基準）
add('data', 1, 'B', 'byte', 'bytes', 'バイト'); add('data', 1 / 8, 'bit', 'bits', 'ビット'); for (const [i, p] of ['K', 'M', 'G', 'T', 'P'].entries()) { add('data', 1000 ** (i + 1), `${p}B`.replace('KB', 'kB'), `${p}B`); add('data', 1024 ** (i + 1), `${p}iB`); }
// ---- 角度（rad）・周波数（Hz）
add('angle', 1, 'rad', 'radian', 'ラジアン'); add('angle', Math.PI / 180, 'deg', '°', 'degree', 'degrees', '度'); add('angle', Math.PI / 200, 'grad', 'gon'); add('angle', 2 * Math.PI, 'turn', 'rev');
add('frequency', 1, 'Hz', 'hertz', 'ヘルツ'); add('frequency', 1e3, 'kHz'); add('frequency', 1e6, 'MHz'); add('frequency', 1e9, 'GHz'); add('frequency', 1 / 60, 'rpm');
// ---- 温度（K）: 基準 = (値 + offset) × f
const temp = (f: number, offset: number, ...names: string[]) => U.push({ dim: 'temperature', f, offset, names });
temp(1, 0, 'K', 'kelvin', 'ケルビン'); temp(1, 273.15, '°C', '℃', 'C', 'degC', 'celsius', '摂氏'); temp(5 / 9, 459.67, '°F', '℉', 'F', 'degF', 'fahrenheit', '華氏'); temp(5 / 9, 0, 'R', 'rankine');

const INDEX = new Map<string, Unit>();
for (const u of U) for (const n of u.names) if (!INDEX.has(n)) INDEX.set(n, u);
const FOLD = new Map<string, Unit>();
for (const u of U) for (const n of u.names) if (!FOLD.has(n.toLowerCase())) FOLD.set(n.toLowerCase(), u);

export class UnitError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'UnitError';
  }
}
/** 単位名から単位を探す（大文字小文字を区別して一致を優先し、なければ区別せずに探す。曖昧な M と m は区別が必要なので、完全一致のみ）。 */
const find = (name: string): Unit => {
  const n = name.trim();
  const u = INDEX.get(n) ?? (n.length > 3 ? FOLD.get(n.toLowerCase()) : undefined);
  if (!u) throw new UnitError(`未知の単位です: ${JSON.stringify(name)}`);
  return u;
};
export const unitDimension = (unit: string): Dimension => find(unit).dim;
/** 対応する単位名（次元を指定すると、その次元のものだけ）。 */
export const listUnits = (dim?: Dimension): string[] => U.filter((u) => !dim || u.dim === dim).flatMap((u) => u.names);

/** 値を単位間で換算する。次元が違えば UnitError。温度は摂氏・華氏・ケルビン・ランキン（0 K 未満はエラー）。 */
export const convertUnit = (value: number, from: string, to: string): number => {
  if (typeof value !== 'number' || Number.isNaN(value)) throw new UnitError('値は数値にしてください');
  const a = find(from);
  const b = find(to);
  if (a.dim !== b.dim) throw new UnitError(`次元が違うため換算できません: ${from}（${a.dim}）→ ${to}（${b.dim}）`);
  if (a.dim === 'temperature') {
    const kelvin = (value + (a.offset ?? 0)) * a.f;
    if (kelvin < -1e-9) throw new UnitError('絶対零度（0 K）より低い温度です');
    return kelvin / b.f - (b.offset ?? 0);
  }
  return (value * a.f) / b.f;
};
/** "5 km"・"-3.5e2 mph"・"72°F" のような文字列を、値と単位に分ける。 */
export const parseQuantity = (text: string): { value: number; unit: string } => {
  const m = /^\s*([+-]?(?:\d+\.?\d*|\.\d+)(?:[eE][+-]?\d+)?)\s*(?![\d,.])(\S.*?)\s*$/.exec(text);
  if (!m) throw new UnitError(`数値と単位に分けられません: ${JSON.stringify(text)}`);
  return { value: Number(m[1]), unit: m[2]! };
};

// ================================================================== 通貨（10 進の正確な計算）
/** ISO 4217 の小数桁（minor unit）。ここにない通貨は 2 桁。 */
export const CURRENCY_DIGITS: Record<string, number> = {
  JPY: 0, KRW: 0, VND: 0, CLP: 0, ISK: 0, HUF: 2, UGX: 0, PYG: 0, RWF: 0, XAF: 0, XOF: 0, XPF: 0, KMF: 0, GNF: 0, DJF: 0, VUV: 0,
  BHD: 3, KWD: 3, OMR: 3, JOD: 3, TND: 3, LYD: 3, IQD: 3,
};
export const currencyDigits = (code: string): number => CURRENCY_DIGITS[code.toUpperCase()] ?? 2;
export type Rounding = 'half-up' | 'half-even' | 'down' | 'up' | 'floor' | 'ceil';
export interface RateTable {
  /** 基準通貨（rates の値は「基準通貨 1 単位あたりの各通貨の量」）。 */
  base: string;
  /** 例: base が USD で JPY が "150.25" なら 1 USD = 150.25 JPY。数値より文字列を勧める（2 進の誤差を避けるため）。 */
  rates: Record<string, string | number>;
}
const parseDecimal = (v: string | number, what: string): { n: bigint; scale: number } => {
  const s = typeof v === 'number' ? (Number.isFinite(v) ? String(v) : 'x') : v.trim();
  const m = /^([+-]?)(\d+)(?:\.(\d+))?(?:[eE]([+-]?\d+))?$/.exec(s);
  if (!m) throw new UnitError(`${what}が数として正しくありません: ${JSON.stringify(v)}`);
  const frac = m[3] ?? '';
  let n = BigInt(m[2]! + frac);
  let scale = frac.length;
  const exp = m[4] ? Number(m[4]) : 0;
  if (Math.abs(exp) > 1000) throw new UnitError(`${what}の指数が大きすぎます`);
  if (exp > 0) n *= 10n ** BigInt(exp);
  else scale -= exp;
  if (scale < 0) {
    n *= 10n ** BigInt(-scale);
    scale = 0;
  }
  return { n: m[1] === '-' ? -n : n, scale };
};
const divRound = (num: bigint, den: bigint, mode: Rounding): bigint => {
  if (den < 0n) {
    num = -num;
    den = -den;
  }
  const q = num / den; // 0 に向かって切り捨て
  const r = num % den;
  if (r === 0n) return q;
  const neg = num < 0n;
  const twice = (r < 0n ? -r : r) * 2n;
  const away = neg ? q - 1n : q + 1n; // 0 から離れる側
  switch (mode) {
    case 'down': return q;
    case 'up': return away;
    case 'floor': return neg ? q - 1n : q;
    case 'ceil': return neg ? q : q + 1n;
    case 'half-up': return twice >= den ? away : q;
    case 'half-even': return twice > den ? away : twice < den ? q : q % 2n === 0n ? q : away;
  }
};
/** 最小単位（例: JPY は 1 円、USD は 1 セント）の整数にした金額の文字列表現。 */
export const toMinorUnits = (amount: string | number, currency: string, rounding: Rounding = 'half-up'): bigint => {
  const a = parseDecimal(amount, '金額');
  const digits = currencyDigits(currency);
  return divRound(a.n * 10n ** BigInt(digits), 10n ** BigInt(a.scale), rounding);
};
export const formatMinorUnits = (minor: bigint, currency: string): string => {
  const d = currencyDigits(currency);
  const neg = minor < 0n;
  const s = (neg ? -minor : minor).toString().padStart(d + 1, '0');
  return (neg ? '-' : '') + (d === 0 ? s : `${s.slice(0, -d)}.${s.slice(-d)}`);
};
/**
 * 通貨を換算する。計算は BigInt の分数で正確に行い、最後に 1 回だけ、換算先の通貨の小数桁（JPY は 0・KWD は 3 など）へ丸める。
 * 為替レートの表は呼び出し側が最新のものを渡す（取得は別の部品）。戻り値は金額の文字列（例 "15025"・"100.50"）。
 */
export const convertCurrency = (amount: string | number, from: string, to: string, table: RateTable, { rounding = 'half-up' }: { rounding?: Rounding } = {}): string => {
  const f = from.toUpperCase();
  const t = to.toUpperCase();
  const base = table.base.toUpperCase();
  const rate = (c: string) => {
    if (c === base) return { n: 1n, scale: 0 };
    const r = table.rates[c] ?? table.rates[c.toLowerCase()];
    if (r === undefined) throw new UnitError(`為替レートがありません: ${c}`);
    const d = parseDecimal(r, `${c} のレート`);
    if (d.n <= 0n) throw new UnitError(`${c} のレートは正の数にしてください`);
    return d;
  };
  const a = parseDecimal(amount, '金額');
  const rf = rate(f);
  const rt = rate(t);
  // 金額 [f] ÷ rf × rt = 金額 [t]（rf・rt は「基準通貨 1 あたり」）。分子 = a·rt、分母 = rf（それぞれの 10 の累乗を合わせる）
  const num = a.n * rt.n * 10n ** BigInt(currencyDigits(t)) * 10n ** BigInt(rf.scale);
  const den = rf.n * 10n ** BigInt(a.scale) * 10n ** BigInt(rt.scale);
  return formatMinorUnits(divRound(num, den, rounding), t);
};
