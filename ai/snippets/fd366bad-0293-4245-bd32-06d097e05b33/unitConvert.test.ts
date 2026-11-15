import { spawnSync } from 'node:child_process';
import { describe, expect, it } from 'vitest';
import { CURRENCY_DIGITS, UnitError, convertCurrency, convertUnit, currencyDigits, formatMinorUnits, listUnits, parseQuantity, toMinorUnits, unitDimension, type Rounding } from './unitConvert';

const rng = (seed: number) => () => ((seed = (seed * 1664525 + 1013904223) >>> 0) / 2 ** 32);
const py = (script: string, input: unknown): any => {
  // 参照実装（pint・decimal）。PYORACLE_PATH に pint を入れた場所を指定すると使える。ない環境では null
  const prelude = `import json,sys,os\np=os.environ.get('PYORACLE_PATH')\nif p: sys.path.insert(0,p)\nd=json.load(sys.stdin)\n`;
  const r = spawnSync('python3', ['-I', '-c', prelude + script], { input: JSON.stringify(input), encoding: 'utf8', maxBuffer: 1 << 28, env: process.env });
  if (r.status !== 0) {
    if (/No module named/.test(r.stderr)) return null;
    throw new Error(r.stderr);
  }
  return JSON.parse(r.stdout);
};
const close = (a: number, b: number, rel = 1e-9) => Math.abs(a - b) <= rel * Math.max(1e-300, Math.abs(a), Math.abs(b)) || Math.abs(a - b) < 1e-12;

/** 自分の単位名 → pint の式 */
const PINT: Record<string, string[]> = {
  length: ['m=meter', 'km=kilometer', 'cm=centimeter', 'mm=millimeter', 'um=micrometer', 'nm=nanometer', 'mi=mile', 'yd=yard', 'ft=foot', 'in=inch', 'nmi=nautical_mile', 'angstrom=angstrom'],
  mass: ['kg=kilogram', 'g=gram', 'mg=milligram', 't=metric_ton', 'lb=pound', 'oz=ounce', 'shortton=short_ton', 'carat=carat'],
  time: ['s=second', 'ms=millisecond', 'us=microsecond', 'ns=nanosecond', 'min=minute', 'h=hour', 'd=day', 'week=week', 'year=year'],
  area: ['m2=meter**2', 'km2=kilometer**2', 'cm2=centimeter**2', 'ha=hectare', 'acre=acre', 'ft2=foot**2'],
  volume: ['L=liter', 'mL=milliliter', 'dL=deciliter', 'm3=meter**3', 'cm3=centimeter**3', 'gal=gallon', 'impgal=imperial_gallon', 'qt=quart', 'pt=pint', 'cup=cup', 'floz=fluid_ounce', 'tbsp=tablespoon', 'tsp=teaspoon'],
  speed: ['m/s=meter/second', 'km/h=kilometer/hour', 'mph=mile/hour', 'kn=knot', 'ft/s=foot/second', 'c=speed_of_light'],
  pressure: ['Pa=pascal', 'kPa=kilopascal', 'MPa=megapascal', 'hPa=hectopascal', 'bar=bar', 'atm=atmosphere', 'psi=psi', 'mmHg=mmHg', 'Torr=torr'],
  energy: ['J=joule', 'kJ=kilojoule', 'MJ=megajoule', 'cal=calorie', 'kcal=kilocalorie', 'Wh=watt_hour', 'kWh=kilowatt_hour', 'eV=electron_volt', 'BTU=Btu'],
  power: ['W=watt', 'kW=kilowatt', 'MW=megawatt', 'hp=horsepower', 'PS=metric_horsepower'],
  force: ['N=newton', 'kN=kilonewton', 'kgf=kilogram_force', 'lbf=pound_force'],
  data: ['B=byte', 'bit=bit', 'kB=kilobyte', 'MB=megabyte', 'GB=gigabyte', 'TB=terabyte', 'KiB=kibibyte', 'MiB=mebibyte', 'GiB=gibibyte', 'TiB=tebibyte'],
  angle: ['rad=radian', 'deg=degree', 'grad=gradian', 'turn=turn'],
  frequency: ['Hz=hertz', 'kHz=kilohertz', 'MHz=megahertz', 'GHz=gigahertz'],
};

describe('単位の換算（pint と照合）', () => {
  it('次元ごとに、すべての単位の組み合わせ × ランダムな値で、pint と相対誤差 1e-9 で一致', () => {
    const r = rng(1);
    const cases: { dim: string; from: string; fromPint: string; to: string; toPint: string; v: number }[] = [];
    for (const [dim, defs] of Object.entries(PINT)) {
      const pairs = defs.map((d) => d.split('=') as [string, string]);
      for (const [a, ap] of pairs) for (const [b, bp] of pairs) cases.push({ dim, from: a, fromPint: ap, to: b, toPint: bp, v: Math.exp((r() - 0.5) * 20) * (r() < 0.2 ? -1 : 1) });
    }
    const exp = py(`import pint
u=pint.UnitRegistry()
out=[]
for c in d:
    try: out.append((c['v']*u(c['fromPint'])).to(u(c['toPint'])).magnitude)
    except Exception as e: out.append(None)
print(json.dumps(out))`, cases);
    if (!exp) return;
    const bad: string[] = [];
    let compared = 0;
    cases.forEach((c, i) => {
      if (exp[i] === null) return;
      compared++;
      const got = convertUnit(c.v, c.from, c.to);
      if (!close(got, exp[i], 1e-9)) bad.push(`${c.v} ${c.from} → ${c.to}: 自分 ${got} / pint ${exp[i]}（${c.dim}）`);
    });
    expect(bad.slice(0, 10)).toEqual([]);
    expect(compared).toBeGreaterThan(cases.length * 0.95);
  });
  it('温度: 摂氏・華氏・ケルビン・ランキンの全組み合わせを pint と照合。絶対零度より低い値はエラー', () => {
    const names: [string, string][] = [['°C', 'degC'], ['°F', 'degF'], ['K', 'kelvin'], ['R', 'degR']];
    const r = rng(2);
    const cases = names.flatMap(([a, ap]) => names.flatMap(([b, bp]) => Array.from({ length: 30 }, () => ({ a, ap, b, bp, v: r() < 0.5 ? 300 * r() : -50 + 200 * r() }))));
    const exp = py(`import pint
u=pint.UnitRegistry()
out=[]
for c in d:
    try: out.append(u.Quantity(c['v'],c['ap']).to(c['bp']).magnitude)
    except Exception as e: out.append(None)
print(json.dumps(out))`, cases);
    let n = 0;
    cases.forEach((c, i) => {
      try {
        const got = convertUnit(c.v, c.a, c.b);
        if (exp && exp[i] !== null) { n++; expect(close(got, exp[i], 1e-9), `${c.v} ${c.a}→${c.b}: ${got} vs ${exp[i]}`).toBe(true); }
      } catch (e) { expect(e).toBeInstanceOf(UnitError); expect(c.v).toBeLessThan(0); }
    });
    if (exp) expect(n).toBeGreaterThan(100);
    expect(convertUnit(0, '°C', 'K')).toBeCloseTo(273.15, 12);
    expect(convertUnit(-40, '°C', '°F')).toBeCloseTo(-40, 12);
    expect(convertUnit(100, '°C', '°F')).toBeCloseTo(212, 12);
    expect(() => convertUnit(-300, '°C', 'K')).toThrow(/絶対零度/);
    expect(() => convertUnit(-1, 'K', '°C')).toThrow(/絶対零度/);
  });
  it('尺貫法・日本の単位（計量法の定義どおり）: 1 尺 = 10/33 m・1 貫 = 3.75 kg・1 坪 = 400/121 m²・1 升 = 2401/1331 L・1 間 = 6 尺', () => {
    expect(convertUnit(1, '尺', 'm')).toBeCloseTo(10 / 33, 14);
    expect(convertUnit(1, '間', '尺')).toBeCloseTo(6, 12);
    expect(convertUnit(10, '寸', '尺')).toBeCloseTo(1, 12);
    expect(convertUnit(1, '里', 'm')).toBeCloseTo(3927.272727, 5);
    expect(convertUnit(1, '貫', 'kg')).toBe(3.75);
    expect(convertUnit(1, '貫', '匁')).toBeCloseTo(1000, 9);
    expect(convertUnit(1, '坪', 'm2')).toBeCloseTo(3.305785, 6);
    expect(convertUnit(1, '升', 'L')).toBeCloseTo(1.8039068, 6);
    expect(convertUnit(10, '合', '升')).toBeCloseTo(1, 12);
    expect(convertUnit(1, '馬力', 'W')).toBeCloseTo(735.49875, 9); // 日本の馬力は PS（仏馬力）
    expect(convertUnit(1, 'hp', 'W')).toBeCloseTo(745.6998715822702, 9);
    expect(convertUnit(1, 'ha', '坪')).toBeCloseTo(3025, 6); // 1 ha ≈ 3025 坪
  });
  it('次元が違う・未知の単位・数値でない値・名前の揺れ（大文字小文字・別名・日本語）', () => {
    expect(() => convertUnit(1, 'km', 'kg')).toThrow(/次元が違う/);
    expect(() => convertUnit(1, 'furlong', 'm')).toThrow(/未知の単位/);
    expect(() => convertUnit(NaN, 'm', 'km')).toThrow(UnitError);
    expect(convertUnit(1, 'KILOMETER', 'm')).toBe(1000);
    expect(convertUnit(1, 'キロメートル', 'メートル')).toBe(1000);
    expect(convertUnit(1, 'MB', 'kB')).toBe(1000); // 完全一致が優先（M と m の取り違え）
    expect(convertUnit(1, 'mm', 'm')).toBeCloseTo(1e-3, 15);
    expect(() => convertUnit(1, 'Mm', 'm')).toThrow(UnitError); // 曖昧な短い名前は大文字小文字を区別して完全一致だけ（Mm は未対応）
  });
});

describe('parseQuantity・listUnits・unitDimension', () => {
  it('数値と単位に分ける（符号・小数・指数・空白なし・日本語・°）。分けられなければエラー', () => {
    expect(parseQuantity('5 km')).toEqual({ value: 5, unit: 'km' });
    expect(parseQuantity('-3.5e2mph')).toEqual({ value: -350, unit: 'mph' });
    expect(parseQuantity(' .5 °C ')).toEqual({ value: 0.5, unit: '°C' });
    expect(parseQuantity('72°F')).toEqual({ value: 72, unit: '°F' });
    expect(parseQuantity('10 坪')).toEqual({ value: 10, unit: '坪' });
    expect(parseQuantity('+7 m/s')).toEqual({ value: 7, unit: 'm/s' });
    for (const bad of ['km', '', '5', 'five km', '1,000 m']) expect(() => parseQuantity(bad), bad).toThrow(UnitError);
  });
  it('単位の一覧と次元', () => {
    expect(listUnits('temperature')).toContain('°F');
    expect(listUnits().length).toBeGreaterThan(200);
    expect(unitDimension('kWh')).toBe('energy');
    expect(unitDimension('坪')).toBe('area');
    expect(new Set(listUnits()).size).toBeLessThanOrEqual(listUnits().length);
  });
});

describe('通貨の換算（Python の decimal と照合）', () => {
  const rates = { base: 'USD', rates: { JPY: '150.25', EUR: '0.92', KWD: '0.307', GBP: '0.79' } };
  it('既知の値: 小数桁（JPY 0・USD 2・KWD 3）・基準通貨経由のクロスレート・同じ通貨・負の金額', () => {
    expect(convertCurrency('100', 'USD', 'JPY', rates)).toBe('15025');
    expect(convertCurrency('100', 'USD', 'KWD', rates)).toBe('30.700');
    expect(convertCurrency('1000', 'JPY', 'EUR', rates)).toBe('6.12'); // 1000 / 150.25 × 0.92 = 6.1230…
    expect(convertCurrency('12.345', 'USD', 'USD', rates)).toBe('12.35'); // 同じ通貨でも丸める
    expect(convertCurrency('-100', 'USD', 'JPY', rates)).toBe('-15025');
    expect(convertCurrency('0', 'USD', 'JPY', rates)).toBe('0');
    expect(convertCurrency(0.1, 'USD', 'JPY', { base: 'USD', rates: { JPY: 3 } })).toBe('0'); // 0.3 円 → 0
    expect(convertCurrency('1e3', 'usd', 'jpy', rates)).toBe('150250'); // 指数・小文字
    expect(currencyDigits('jpy')).toBe(0);
    expect(currencyDigits('XYZ')).toBe(2);
    expect(Object.keys(CURRENCY_DIGITS)).toContain('KWD');
  });
  it('0.1 + 0.2 のような 2 進の誤差が出ない。金額は文字列・レートも文字列で、結果が正確', () => {
    expect(convertCurrency('0.3', 'USD', 'USD', rates)).toBe('0.30');
    expect(convertCurrency('1000000000000.01', 'USD', 'USD', rates)).toBe('1000000000000.01'); // 2 進の倍精度では桁があふれる額
    expect(convertCurrency('9007199254740993', 'USD', 'USD', rates)).toBe('9007199254740993.00'); // 2^53 + 1
    expect(toMinorUnits('19.99', 'USD')).toBe(1999n);
    expect(toMinorUnits('1234', 'JPY')).toBe(1234n);
    expect(toMinorUnits('1.2345', 'KWD')).toBe(1235n); // half-up
    expect(formatMinorUnits(-5n, 'USD')).toBe('-0.05');
    expect(formatMinorUnits(5n, 'JPY')).toBe('5');
    expect(formatMinorUnits(12345n, 'KWD')).toBe('12.345');
  });
  it('丸めの 6 種類（half-up・half-even・down・up・floor・ceil）を、正の数と負の数で', () => {
    const r = (a: string, m: Rounding) => convertCurrency(a, 'USD', 'USD', rates, { rounding: m });
    const table: [string, Record<Rounding, string>][] = [
      ['0.005', { 'half-up': '0.01', 'half-even': '0.00', down: '0.00', up: '0.01', floor: '0.00', ceil: '0.01' }],
      ['0.015', { 'half-up': '0.02', 'half-even': '0.02', down: '0.01', up: '0.02', floor: '0.01', ceil: '0.02' }],
      ['-0.005', { 'half-up': '-0.01', 'half-even': '0.00', down: '0.00', up: '-0.01', floor: '-0.01', ceil: '0.00' }],
      ['-0.015', { 'half-up': '-0.02', 'half-even': '-0.02', down: '-0.01', up: '-0.02', floor: '-0.02', ceil: '-0.01' }],
      ['0.004', { 'half-up': '0.00', 'half-even': '0.00', down: '0.00', up: '0.01', floor: '0.00', ceil: '0.01' }],
      ['0.006', { 'half-up': '0.01', 'half-even': '0.01', down: '0.00', up: '0.01', floor: '0.00', ceil: '0.01' }],
    ];
    for (const [a, exp] of table) for (const m of Object.keys(exp) as Rounding[]) expect(r(a, m), `${a} ${m}`).toBe(exp[m]);
  });
  it('エラー: レートなし・0 以下のレート・金額やレートが数でない・巨大な指数', () => {
    expect(() => convertCurrency('1', 'USD', 'CHF', rates)).toThrow(/レートがありません/);
    expect(() => convertCurrency('1', 'USD', 'JPY', { base: 'USD', rates: { JPY: '0' } })).toThrow(/正の数/);
    expect(() => convertCurrency('1', 'USD', 'JPY', { base: 'USD', rates: { JPY: '-1' } })).toThrow(/正の数/);
    for (const bad of ['abc', '', '1,000', '1.2.3', NaN, Infinity, '0x10', ' ']) expect(() => convertCurrency(bad as string, 'USD', 'JPY', rates), String(bad)).toThrow(UnitError);
    expect(() => convertCurrency('1e999999', 'USD', 'JPY', rates)).toThrow(/大きすぎ/);
    expect(() => convertCurrency('1', 'USD', 'JPY', { base: 'USD', rates: { JPY: 'x' } })).toThrow(UnitError);
  });
  it('ランダムな金額・レート・通貨・丸めの 6000 件を、Python の Fraction と Decimal で独立に計算した結果と照合', () => {
    const r = rng(8);
    const codes = ['USD', 'JPY', 'EUR', 'KWD', 'GBP'];
    const digits: Record<string, number> = { USD: 2, JPY: 0, EUR: 2, KWD: 3, GBP: 2 };
    const modes: Rounding[] = ['half-up', 'half-even', 'down', 'up', 'floor', 'ceil'];
    const dec = (maxInt: number, maxFrac: number) => `${r() < 0.15 ? '-' : ''}${Math.floor(r() * maxInt)}.${String(Math.floor(r() * 10 ** maxFrac)).padStart(maxFrac, '0')}`;
    const cases = Array.from({ length: 6000 }, () => ({
      amount: r() < 0.3 ? String(Math.floor(r() * 100000)) : dec(100000, 1 + Math.floor(r() * 5)),
      from: codes[Math.floor(r() * 5)]!, to: codes[Math.floor(r() * 5)]!, mode: modes[Math.floor(r() * 6)]!,
      rates: { JPY: dec(300, 4).replace('-', ''), EUR: dec(2, 5).replace('-', ''), KWD: dec(1, 5).replace('-', ''), GBP: dec(1, 5).replace('-', '') },
    })).map((c) => ({ ...c, rates: Object.fromEntries(Object.entries(c.rates).map(([k, v]) => [k, Number(v) === 0 ? '1.5' : v])) as Record<string, string> }));
    const exp = py(`from fractions import Fraction as F
from decimal import Decimal, ROUND_HALF_UP, ROUND_HALF_EVEN, ROUND_DOWN, ROUND_UP, ROUND_FLOOR, ROUND_CEILING
M={'half-up':ROUND_HALF_UP,'half-even':ROUND_HALF_EVEN,'down':ROUND_DOWN,'up':ROUND_UP,'floor':ROUND_FLOOR,'ceil':ROUND_CEILING}
D={'USD':2,'JPY':0,'EUR':2,'KWD':3,'GBP':2}
out=[]
for c in d:
    rate=lambda k: F(1) if k=='USD' else F(c['rates'][k])
    exact=F(c['amount'])/rate(c['from'])*rate(c['to'])
    q=Decimal(1).scaleb(-D[c['to']])
    # Fraction → 十分に長い Decimal ではなく、整数の分数から直接丸める（Decimal の丸めに渡すため、分子分母から正確な Decimal を作る）
    n,den=exact.numerator,exact.denominator
    from decimal import getcontext
    getcontext().prec=200
    v=Decimal(n)/Decimal(den)
    # 丸め境界の判定は、200 桁の精度で十分（有限小数の境界は正確に表せる）
    out.append(str(v.quantize(q,rounding=M[c['mode']])))
print(json.dumps(out))`, cases);
    if (!exp) return;
    const bad: string[] = [];
    cases.forEach((c, i) => {
      const got = convertCurrency(c.amount, c.from, c.to, { base: 'USD', rates: c.rates }, { rounding: c.mode });
      const want = exp[i] === '-0' || /^-0(\.0+)?$/.test(exp[i]) ? exp[i].replace('-', '') : exp[i];
      const g = /^-0(\.0+)?$/.test(got) ? got.replace('-', '') : got;
      if (g !== want) bad.push(`${c.amount} ${c.from}→${c.to} ${c.mode} rates=${JSON.stringify(c.rates)}: 自分 ${got} / Python ${exp[i]}`);
    });
    expect(bad.slice(0, 5)).toEqual([]);
  });
});
