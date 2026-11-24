/**
 * 回答の「根拠のない具体的な値」の検出（RAG・要約・報告書の生成で、資料に無い数字や名前を作っていないか）
 *
 * 回答から検証しやすい具体的な値を取り出し、資料（検索で渡した文書）の中に同じ値があるかを調べる:
 * - 数値（金額・割合・件数。「1,200円」「1200 円」「１２００円」「1.2千」は同じ値として比べる）
 * - 日付（2026年4月1日・2026/4/1・4月1日・令和8年4月1日 → 年月日で比べる）
 * - 固有名詞らしい語（カタカナ語・英大文字で始まる語・型番・「」で囲まれた語）
 * - 文単位で、資料との語の重なり（文字 2-gram の再現率）が低い文
 * 結果は「根拠の無い値」と「根拠の弱い文」の一覧。値が資料にあっても意味が合っているとは限らないので、最終判断は人か別の検証で行う
 */

export interface Finding {
  kind: 'number' | 'date' | 'name';
  value: string;
  /** 回答の中の位置 */
  index: number;
  sentence: string;
}

export interface GroundingReport {
  unsupported: Finding[];
  weakSentences: { sentence: string; support: number }[];
  checked: number;
  /** 根拠のある値の割合（0〜1。値が 1 つも無ければ 1） */
  supportRate: number;
}

const norm = (s: string) => s.normalize('NFKC');
const UNITS: Record<string, number> = { 千: 1e3, 万: 1e4, 億: 1e8, 兆: 1e12, k: 1e3, K: 1e3, M: 1e6 };

/** 文字列の中の数値をすべて取り出して正規化する（年号らしい 4 桁は日付の側で扱うので除く） */
export function extractNumbers(text: string): { value: number; raw: string; index: number }[] {
  const out: { value: number; raw: string; index: number }[] = [];
  const t = norm(text);
  for (const m of t.matchAll(/(\d{1,3}(?:,\d{3})+|\d+)(?:\.(\d+))?\s*([千万億兆kKM])?/g)) {
    const after = t.slice(m.index! + m[0].length, m.index! + m[0].length + 1);
    const raw = m[0];
    const n = Number(`${m[1]!.replace(/,/g, '')}${m[2] ? `.${m[2]}` : ''}`) * (m[3] ? UNITS[m[3]]! : 1);
    if (/^\d{4}$/.test(raw.trim()) && /[年/\-.]/.test(after)) continue; // 年
    if (/[月日/\-]/.test(after) && Number(m[1]) <= 31 && !m[3]) continue; // 日付の月・日
    if (/\d[/\-.]$/.test(t.slice(Math.max(0, m.index! - 2), m.index!)) && Number(m[1]) <= 31 && !m[3]) continue; // 4/1 の 1
    out.push({ value: n, raw: raw.trim(), index: m.index! });
  }
  return out;
}

const ERA: Record<string, number> = { 令和: 2018, 平成: 1988, 昭和: 1925 };

/** 日付を YYYY-MM-DD（年が無ければ --MM-DD）にして取り出す */
export function extractDates(text: string): { value: string; raw: string; index: number }[] {
  const t = norm(text);
  const out: { value: string; raw: string; index: number }[] = [];
  const pad = (n: string | number) => String(n).padStart(2, '0');
  const taken: [number, number][] = [];
  const add = (value: string, raw: string, index: number) => {
    if (taken.some(([a, b]) => index < b && index + raw.length > a)) return;
    taken.push([index, index + raw.length]);
    out.push({ value, raw, index });
  };
  for (const m of t.matchAll(/(令和|平成|昭和)(\d{1,2}|元)年(\d{1,2})月(\d{1,2})日/g)) add(`${ERA[m[1]!]! + (m[2] === '元' ? 1 : Number(m[2]))}-${pad(m[3]!)}-${pad(m[4]!)}`, m[0], m.index!);
  for (const m of t.matchAll(/(\d{4})[年/\-.](\d{1,2})[月/\-.](\d{1,2})日?/g)) add(`${m[1]}-${pad(m[2]!)}-${pad(m[3]!)}`, m[0], m.index!);
  for (const m of t.matchAll(/(\d{1,2})月(\d{1,2})日/g)) add(`--${pad(m[1]!)}-${pad(m[2]!)}`, m[0], m.index!);
  return out.sort((a, b) => a.index - b.index);
}

const STOP_NAMES = new Set(['ai', 'api', 'llm', 'faq', 'pdf', 'url', 'id', 'ok', 'the', 'this', 'it']);

/** 固有名詞らしい語（カタカナ 3 文字以上・英大文字始まり・英数字の型番・「」の中） */
export function extractNames(text: string): { value: string; index: number }[] {
  const t = norm(text);
  const out: { value: string; index: number }[] = [];
  for (const m of t.matchAll(/「([^「」]{2,30})」|([ァ-ヴー]{3,})|\b([A-Z][A-Za-z0-9&.-]{2,}(?:\s[A-Z][A-Za-z0-9&.-]+)*)|\b([A-Za-z]+-?\d[\w-]*)\b/g)) {
    const v = (m[1] ?? m[2] ?? m[3] ?? m[4])!;
    if (STOP_NAMES.has(v.toLowerCase()) || /^ー+$/.test(v)) continue;
    out.push({ value: v, index: m.index! });
  }
  return out;
}

const grams = (s: string) => {
  const c = [...norm(s).toLowerCase().replace(/[\s\p{P}]+/gu, '')];
  const g = new Set<string>();
  for (let i = 0; i + 1 < c.length; i++) g.add(c[i]! + c[i + 1]!);
  return g;
};

export function checkGrounding(answer: string, sources: string[], { weakThreshold = 0.35, numberTolerance = 0 }: { weakThreshold?: number; numberTolerance?: number } = {}): GroundingReport {
  const src = norm(sources.join('\n'));
  const srcNumbers = extractNumbers(src).map((n) => n.value);
  const srcDates = new Set(extractDates(src).flatMap((d) => [d.value, `--${d.value.slice(5)}`]));
  const srcCompact = src.toLowerCase().replace(/\s+/g, '');
  const srcGrams = grams(src);
  const sentences = norm(answer).split(/(?<=[。．！？!?\n])|(?<=\.)\s+/).filter((s) => s.trim());
  const unsupported: Finding[] = [];
  const weakSentences: GroundingReport['weakSentences'] = [];
  let checked = 0;
  let offset = 0;
  const a = norm(answer);
  for (const sentence of sentences) {
    const base = a.indexOf(sentence, offset);
    offset = base + sentence.length;
    const dates = extractDates(sentence);
    for (const d of dates) {
      checked++;
      if (!srcDates.has(d.value)) unsupported.push({ kind: 'date', value: d.raw, index: base + d.index, sentence: sentence.trim() });
    }
    for (const n of extractNumbers(sentence)) {
      if (dates.some((d) => n.index >= d.index && n.index < d.index + d.raw.length)) continue;
      checked++;
      if (!srcNumbers.some((v) => Math.abs(v - n.value) <= numberTolerance * Math.max(1, Math.abs(v)))) unsupported.push({ kind: 'number', value: n.raw, index: base + n.index, sentence: sentence.trim() });
    }
    for (const nm of extractNames(sentence)) {
      checked++;
      if (!srcCompact.includes(nm.value.toLowerCase().replace(/\s+/g, ''))) unsupported.push({ kind: 'name', value: nm.value, index: base + nm.index, sentence: sentence.trim() });
    }
    const g = grams(sentence);
    if (g.size >= 6) {
      let hit = 0;
      for (const x of g) if (srcGrams.has(x)) hit++;
      const support = hit / g.size;
      if (support < weakThreshold) weakSentences.push({ sentence: sentence.trim(), support: Math.round(support * 100) / 100 });
    }
  }
  return { unsupported, weakSentences, checked, supportRate: checked ? Math.round(((checked - unsupported.length) / checked) * 100) / 100 : 1 };
}
