/**
 * ばらばらな日付表記を "YYYY-MM-DD" にそろえる（Excel・紙の帳票の転記・アンケート・旧システムの移行データ）
 *
 * 読める表記:
 * - 2026-11-24 / 2026/11/24 / 2026.11.24 / 20261124 / 2026年11月24日 / ２０２６年１１月２４日（全角）
 * - 和暦: 令和8年11月24日・R8.11.24・R08/11/24・令和元年5月1日・H31.4.30・平成三十一年（漢数字）・S64.1.7・昭和・大正・明治
 * - 年なし: 11/24・11月24日（referenceDate の年。未来にしたくない場合は preferPast: true で前年にする）
 * - 2 桁の年: 26/11/24（pivotYear 未満は 2000 年代、以上は 1900 年代。既定 50）
 * - Excel の日付シリアル値: 46350（1900 年うるう年の誤りを考慮。60 は存在しない 1900-02-29 なのでエラー）
 * - 曜日の付記「2026/11/24(火)」は読み飛ばし、曜日が日付と合わなければ警告を返す
 * 存在しない日付（2026-02-30・令和1年4月30日 = 平成の期間）はエラー。日/月の順があいまいな "03/04/2026" は order で決める（既定は年/月/日・月/日/年）
 */

export interface DateResult {
  date: string;
  /** どの形式として読んだか */
  format: string;
  warnings: string[];
}

export interface NormalizeOptions {
  /** 年が無いときの基準日（既定は今日） */
  referenceDate?: Date;
  preferPast?: boolean;
  pivotYear?: number;
  /** "03/04/2026" のような 3 つの数字の並びを月日年と日月年のどちらで読むか */
  order?: 'MDY' | 'DMY';
}

const ERAS: { names: string[]; start: string; end: string; offset: number }[] = [
  { names: ['令和', 'R'], start: '2019-05-01', end: '9999-12-31', offset: 2018 },
  { names: ['平成', 'H'], start: '1989-01-08', end: '2019-04-30', offset: 1988 },
  { names: ['昭和', 'S'], start: '1926-12-25', end: '1989-01-07', offset: 1925 },
  { names: ['大正', 'T'], start: '1912-07-30', end: '1926-12-24', offset: 1911 },
  { names: ['明治', 'M'], start: '1873-01-01', end: '1912-07-29', offset: 1867 },
];

const KANJI: Record<string, number> = { 〇: 0, 一: 1, 二: 2, 三: 3, 四: 4, 五: 5, 六: 6, 七: 7, 八: 8, 九: 9 };
/** 「三十一」「十二」「二〇二六」「元」を数字にする（日付用の小さな数だけ） */
function kanjiToNumber(s: string): string {
  return s.replace(/[〇一二三四五六七八九十元]+/g, (m) => {
    if (m === '元') return '1';
    if (!m.includes('十')) return [...m].map((c) => KANJI[c]).join('');
    const [a, b] = m.split('十');
    return String((a ? KANJI[a]! : 1) * 10 + (b ? KANJI[b]! : 0));
  });
}

const pad = (n: number) => String(n).padStart(2, '0');
const DOW = ['日', '月', '火', '水', '木', '金', '土'];

function valid(y: number, m: number, d: number): boolean {
  if (!(y >= 1 && y <= 9999 && m >= 1 && m <= 12 && d >= 1)) return false;
  return d <= new Date(Date.UTC(y, m, 0)).getUTCDate();
}

export class DateParseError extends Error {
  constructor(message: string, readonly input: string) {
    super(message);
    this.name = 'DateParseError';
  }
}

export function excelSerialToDate(serial: number): string {
  if (!Number.isInteger(serial) || serial < 1 || serial > 2958465) throw new RangeError(`Excel のシリアル値の範囲外: ${serial}`);
  if (serial === 60) throw new RangeError('シリアル値 60 は Excel の誤り（存在しない 1900-02-29）です');
  // 1900-01-01 = 1。60 以降は 1 日ずれている（1900 年をうるう年として扱っているため）
  const days = serial < 60 ? serial - 1 : serial - 2;
  return new Date(Date.UTC(1900, 0, 1) + days * 86_400_000).toISOString().slice(0, 10);
}

export function normalizeDate(input: string, opts: NormalizeOptions = {}): DateResult {
  const warnings: string[] = [];
  const ref = opts.referenceDate ?? new Date();
  let s = input.normalize('NFKC').trim();
  // 曜日の付記を外す
  let dow: string | null = null;
  s = s.replace(/[(（]\s*([日月火水木金土])(?:曜日?)?\s*[)）]\s*$/, (_, d: string) => {
    dow = d;
    return '';
  }).trim();
  s = kanjiToNumber(s);
  const done = (y: number, m: number, d: number, format: string): DateResult => {
    if (!valid(y, m, d)) throw new DateParseError(`存在しない日付です: ${y}-${pad(m)}-${pad(d)}`, input);
    const date = `${String(y).padStart(4, '0')}-${pad(m)}-${pad(d)}`;
    if (dow !== null) {
      const actual = DOW[new Date(Date.UTC(y, m - 1, d)).getUTCDay()]!;
      if (actual !== dow) warnings.push(`曜日が合いません（${dow} と書かれていますが ${actual}曜日です）`);
    }
    return { date, format, warnings };
  };

  let m: RegExpExecArray | null;
  // 和暦
  for (const era of ERAS) {
    const re = new RegExp(`^(?:${era.names[0]}|${era.names[1]})\\s*(\\d{1,2})\\s*(?:年|[./-])\\s*(\\d{1,2})\\s*(?:月|[./-])\\s*(\\d{1,2})\\s*日?$`, 'i');
    if ((m = re.exec(s))) {
      const y = era.offset + Number(m[1]);
      const r = done(y, Number(m[2]), Number(m[3]), `和暦（${era.names[0]}）`);
      if (r.date < era.start || r.date > era.end) throw new DateParseError(`${era.names[0]}${m[1]}年${Number(m[2])}月${Number(m[3])}日 は${era.names[0]}の期間外です`, input);
      return r;
    }
  }
  // 西暦 4 桁
  if ((m = /^(\d{4})\s*(?:年|[./-])\s*(\d{1,2})\s*(?:月|[./-])\s*(\d{1,2})\s*日?$/.exec(s))) return done(+m[1]!, +m[2]!, +m[3]!, 'YYYY-MM-DD');
  if ((m = /^(\d{4})(\d{2})(\d{2})$/.exec(s))) return done(+m[1]!, +m[2]!, +m[3]!, 'YYYYMMDD');
  // 月/日/年・日/月/年（4 桁の年が末尾）
  if ((m = /^(\d{1,2})[./-](\d{1,2})[./-](\d{4})$/.exec(s))) {
    const [a, b] = [+m[1]!, +m[2]!];
    if (opts.order === undefined && a <= 12 && b <= 12 && a !== b) warnings.push('月と日の順があいまいです（月/日/年として読みました）');
    return opts.order === 'DMY' ? done(+m[3]!, b, a, 'DD/MM/YYYY') : done(+m[3]!, a, b, 'MM/DD/YYYY');
  }
  // 2 桁の年
  if ((m = /^(\d{2})[./-](\d{1,2})[./-](\d{1,2})$/.exec(s))) {
    const yy = +m[1]!;
    const y = yy < (opts.pivotYear ?? 50) ? 2000 + yy : 1900 + yy;
    warnings.push(`2 桁の年を ${y} 年として読みました`);
    return done(y, +m[2]!, +m[3]!, 'YY/MM/DD');
  }
  // 年なし
  if ((m = /^(\d{1,2})\s*(?:月|[./-])\s*(\d{1,2})\s*日?$/.exec(s))) {
    let y = ref.getFullYear();
    const [mo, d] = [+m[1]!, +m[2]!];
    const refStr = `${y}-${pad(ref.getMonth() + 1)}-${pad(ref.getDate())}`;
    if (opts.preferPast && `${y}-${pad(mo)}-${pad(d)}` > refStr) y--;
    warnings.push(`年が無いので ${y} 年として読みました`);
    return done(y, mo, d, 'MM/DD');
  }
  // Excel のシリアル値（1〜6 桁の整数。8 桁は YYYYMMDD として上で処理済み）
  if ((m = /^(\d{1,6})$/.exec(s)) && +m[1]! >= 1) {
    try {
      const date = excelSerialToDate(+m[1]!);
      return { date, format: 'Excel シリアル値', warnings: ['Excel の日付シリアル値として読みました'] };
    } catch (e) {
      throw new DateParseError((e as Error).message, input);
    }
  }
  throw new DateParseError(`日付として読めません: "${input}"`, input);
}

/** 読めなかったものを null にして、まとめて変換する（取り込みの前処理用） */
export function normalizeDates(values: string[], opts?: NormalizeOptions): { value: string; date: string | null; error?: string; warnings: string[] }[] {
  return values.map((value) => {
    try {
      const r = normalizeDate(value, opts);
      return { value, date: r.date, warnings: r.warnings };
    } catch (e) {
      return { value, date: null, error: (e as Error).message, warnings: [] };
    }
  });
}
