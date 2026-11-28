/**
 * next-intl（ICU メッセージ形式）の言語ごとのメッセージ JSON を突き合わせ、CI で食い違いを見つける。
 * - 基準の言語（既定 ja）と比べて、キーの不足（missing）・余分（extra）・文字列と名前空間の取り違え（type-mismatch）を出す。
 * - プレースホルダー（{name}・{count, plural, …}・{d, date, short} など、plural / select の分岐の中も含む）の名前と種類の違いを出す。
 *   plural の分岐（one / few / other など）は言語ごとに違ってよいので比べない。分岐に other がないものは構文の誤りにする。
 * - リッチテキストのタグ（<link>…</link>）の違い、構文の誤り（括弧の対応・タグの閉じ忘れ）、'.' を含むキー（next-intl では使えない）、空文字も出す。
 * - アポストロフィの扱いは ICU と同じ（'' は ' そのもの、'{ … }' は文字として扱う）。
 *
 * i18next の {{name}} 形式ではなく、next-intl / FormatJS（intl-messageformat）の {name} 形式が対象。
 * 置き場所: scripts/check-messages.ts（使用例を参照）。package.json に "i18n:check": "tsx scripts/check-messages.ts" を足して CI で走らせる。
 */

export type IssueCode = 'missing' | 'extra' | 'type-mismatch' | 'placeholder-mismatch' | 'tag-mismatch' | 'syntax' | 'invalid-key' | 'empty';
export type MessageIssue = {
  locale: string;
  key: string;
  code: IssueCode;
  /** error は CI を落とす。warning（余分なキー・空文字）は strict のときだけ落とす。 */
  severity: 'error' | 'warning';
  message: string;
};

export type IcuInfo = {
  /** 引数名 → 種類（'string' | 'number' | 'date' | 'time' | 'plural' | 'selectordinal' | 'select' など）。同じ名前の種類が複数なら '|' で連結。 */
  args: Map<string, string>;
  /** リッチテキストのタグ名（重複なし・並べ替え済み）。 */
  tags: string[];
};

export class IcuSyntaxError extends Error {
  constructor(message: string, readonly offset: number) {
    super(`${message}（${offset} 文字目）`);
    this.name = 'IcuSyntaxError';
  }
}

const SIMPLE_TYPES = new Set(['number', 'date', 'time', 'spellout', 'ordinal', 'duration']);
const BRANCH_TYPES = new Set(['plural', 'selectordinal', 'select']);

/** ICU メッセージを読み、引数とタグを取り出す。構文の誤りは IcuSyntaxError。 */
export function parseIcu(message: string): IcuInfo {
  const args = new Map<string, Set<string>>();
  const tags = new Set<string>();
  let i = 0;
  const s = message;
  const ws = () => {
    while (i < s.length && /\s/.test(s[i]!)) i++;
  };
  const addArg = (name: string, type: string) => {
    let set = args.get(name);
    if (!set) args.set(name, (set = new Set()));
    set.add(type);
  };

  /** 文字列部分を読む。nested なら対応する '}' の位置で止まる。 */
  const text = (nested: boolean, inPlural: boolean, depth: number): void => {
    if (depth > 20) throw new IcuSyntaxError('入れ子が深すぎます', i);
    const open: { name: string; at: number }[] = [];
    while (i < s.length) {
      const ch = s[i]!;
      if (ch === "'") {
        const next = s[i + 1];
        if (next === "'") {
          i += 2;
        } else if (next === '{' || next === '}' || next === '<' || next === '>' || (inPlural && next === '#')) {
          // 次の単独の ' まで（'' は ' として続ける）を文字として読み飛ばす
          i += 1;
          for (;;) {
            if (i >= s.length) break;
            if (s[i] === "'" && s[i + 1] === "'") i += 2;
            else if (s[i] === "'") {
              i += 1;
              break;
            } else i += 1;
          }
        } else i += 1;
      } else if (ch === '{') {
        i += 1;
        argument(depth);
      } else if (ch === '}') {
        if (!nested) throw new IcuSyntaxError("対応する '{' のない '}' があります", i);
        if (open.length) throw new IcuSyntaxError(`タグ <${open.at(-1)!.name}> が閉じていません`, open.at(-1)!.at);
        return;
      } else if (ch === '<') {
        const m = /^<(\/?)([a-zA-Z][\w-]*)\s*(\/?)>/.exec(s.slice(i));
        if (!m) {
          i += 1;
          continue;
        }
        const [all, closing, name, selfClosing] = m;
        if (closing) {
          const top = open.pop();
          if (!top || top.name !== name) throw new IcuSyntaxError(`閉じタグ </${name}> に対応する開始タグがありません`, i);
        } else {
          tags.add(name!);
          if (!selfClosing) open.push({ name: name!, at: i });
        }
        i += all.length;
      } else i += 1;
    }
    if (nested) throw new IcuSyntaxError("'}' が足りません", s.length);
    if (open.length) throw new IcuSyntaxError(`タグ <${open.at(-1)!.name}> が閉じていません`, open.at(-1)!.at);
  };

  /** '{' の直後から、対応する '}' の直後までを読む。 */
  const argument = (depth: number): void => {
    const start = i - 1;
    ws();
    const name = /^[^\s,{}#'<>]+/.exec(s.slice(i))?.[0];
    if (!name) throw new IcuSyntaxError('引数名がありません', start);
    i += name.length;
    ws();
    if (s[i] === '}') {
      i += 1;
      addArg(name, 'string');
      return;
    }
    if (s[i] !== ',') throw new IcuSyntaxError(`引数 {${name}} の書き方が正しくありません`, i);
    i += 1;
    ws();
    const type = /^[a-zA-Z]+/.exec(s.slice(i))?.[0];
    if (!type) throw new IcuSyntaxError(`引数 {${name}} の種類がありません`, i);
    i += type.length;
    ws();
    if (SIMPLE_TYPES.has(type)) {
      addArg(name, type);
      if (s[i] === '}') {
        i += 1;
        return;
      }
      if (s[i] !== ',') throw new IcuSyntaxError(`引数 {${name}, ${type}} の書き方が正しくありません`, i);
      // 書式（short・::currency/JPY など）は '}' まで読み飛ばす
      const end = s.indexOf('}', i);
      if (end < 0) throw new IcuSyntaxError("'}' が足りません", s.length);
      if (s.slice(i, end).includes('{')) throw new IcuSyntaxError(`引数 {${name}, ${type}} の書式に '{' があります`, i);
      i = end + 1;
      return;
    }
    if (!BRANCH_TYPES.has(type)) throw new IcuSyntaxError(`未知の引数の種類です: ${type}`, i);
    addArg(name, type);
    if (s[i] !== ',') throw new IcuSyntaxError(`{${name}, ${type}} に分岐がありません`, i);
    i += 1;
    const selectors = new Set<string>();
    for (;;) {
      ws();
      if (s[i] === '}') {
        i += 1;
        break;
      }
      if (i >= s.length) throw new IcuSyntaxError("'}' が足りません", s.length);
      const sel = /^(offset:\s*\d+|=?[^\s{}]+)/.exec(s.slice(i))?.[0];
      if (!sel) throw new IcuSyntaxError(`{${name}, ${type}} の分岐の名前がありません`, i);
      i += sel.length;
      if (sel.startsWith('offset:')) continue;
      if (selectors.has(sel)) throw new IcuSyntaxError(`{${name}, ${type}} の分岐 ${sel} が重複しています`, i);
      selectors.add(sel);
      ws();
      if (s[i] !== '{') throw new IcuSyntaxError(`分岐 ${sel} の後に '{' がありません`, i);
      i += 1;
      text(true, type !== 'select', depth + 1);
      i += 1; // 分岐の '}'
    }
    if (!selectors.has('other')) throw new IcuSyntaxError(`{${name}, ${type}} に other の分岐がありません`, start);
  };

  text(false, false, 0);
  return { args: new Map([...args].map(([k, v]) => [k, [...v].sort().join('|')])), tags: [...tags].sort() };
}

type Flat = { leaves: Map<string, string>; namespaces: Set<string>; issues: MessageIssue[] };

/** メッセージの木を「a.b.c → 文字列」に平らにする。値が文字列でも名前空間でもないものは type-mismatch。 */
export function flattenMessages(tree: unknown, locale: string): Flat {
  const flat: Flat = { leaves: new Map(), namespaces: new Set(), issues: [] };
  const visit = (node: unknown, path: string[]) => {
    const key = path.join('.');
    if (typeof node === 'string') {
      flat.leaves.set(key, node);
      return;
    }
    if (typeof node !== 'object' || node === null || Array.isArray(node)) {
      flat.issues.push({ locale, key: key || '(全体)', code: 'type-mismatch', severity: 'error', message: `値は文字列か、キーを持つオブジェクトにしてください（${Array.isArray(node) ? '配列' : node === null ? 'null' : typeof node}）` });
      return;
    }
    if (path.length) flat.namespaces.add(key);
    for (const [k, v] of Object.entries(node)) {
      if (k.includes('.') || k === '') {
        flat.issues.push({ locale, key: [...path, k].join('.'), code: 'invalid-key', severity: 'error', message: "キーに '.' や空文字は使えません（next-intl は '.' を名前空間の区切りに使う）" });
        continue;
      }
      visit(v, [...path, k]);
    }
  };
  visit(tree, []);
  return flat;
}

export type CheckOptions = {
  /** 基準の言語（既定は catalogs の最初のキー）。 */
  baseLocale?: string;
  /** 比べないキー（前方一致。例: ['Legal.'] は訳さない約款の名前空間）。 */
  ignore?: readonly string[];
  /** 空文字を許す（既定 false）。 */
  allowEmpty?: boolean;
};

const describeArgs = (m: Map<string, string>) => [...m].map(([k, t]) => (t === 'string' ? `{${k}}` : `{${k}, ${t}}`)).sort();

/** 言語ごとのメッセージを突き合わせる。catalogs は { ja: {...}, en: {...} }。 */
export function checkMessages(catalogs: Record<string, unknown>, opts: CheckOptions = {}): MessageIssue[] {
  const locales = Object.keys(catalogs);
  const base = opts.baseLocale ?? locales[0];
  if (!base || !(base in catalogs)) throw new Error(`基準の言語 ${String(base)} のメッセージがありません`);
  const ignored = (key: string) => (opts.ignore ?? []).some((p) => key === p || key.startsWith(p.endsWith('.') ? p : `${p}.`));
  const issues: MessageIssue[] = [];
  const flats = new Map(locales.map((l) => [l, flattenMessages(catalogs[l], l)]));
  const parsed = new Map<string, Map<string, IcuInfo | null>>();

  for (const [locale, flat] of flats) {
    issues.push(...flat.issues);
    const infos = new Map<string, IcuInfo | null>();
    for (const [key, text] of flat.leaves) {
      if (ignored(key)) continue;
      if (text.trim() === '' && !opts.allowEmpty) issues.push({ locale, key, code: 'empty', severity: 'warning', message: '空の文字列です' });
      try {
        infos.set(key, parseIcu(text));
      } catch (e) {
        infos.set(key, null);
        issues.push({ locale, key, code: 'syntax', severity: 'error', message: e instanceof Error ? e.message : String(e) });
      }
    }
    parsed.set(locale, infos);
  }

  const b = flats.get(base)!;
  const bInfo = parsed.get(base)!;
  for (const locale of locales) {
    if (locale === base) continue;
    const t = flats.get(locale)!;
    const tInfo = parsed.get(locale)!;
    const mismatched: string[] = [];
    const under = (key: string) => mismatched.some((m) => key === m || key.startsWith(`${m}.`));
    for (const key of b.leaves.keys()) {
      if (t.namespaces.has(key) && !ignored(key)) {
        mismatched.push(key);
        issues.push({ locale, key, code: 'type-mismatch', severity: 'error', message: `${base} では文字列ですが、${locale} では名前空間（オブジェクト）です` });
      }
    }
    for (const key of t.leaves.keys()) {
      if (b.namespaces.has(key) && !ignored(key)) {
        mismatched.push(key);
        issues.push({ locale, key, code: 'type-mismatch', severity: 'error', message: `${base} では名前空間（オブジェクト）ですが、${locale} では文字列です` });
      }
    }
    for (const key of b.leaves.keys()) {
      if (ignored(key) || under(key) || t.leaves.has(key)) continue;
      issues.push({ locale, key, code: 'missing', severity: 'error', message: `${base} にあるキーが ${locale} にありません` });
    }
    for (const key of t.leaves.keys()) {
      if (ignored(key) || under(key) || b.leaves.has(key)) continue;
      issues.push({ locale, key, code: 'extra', severity: 'warning', message: `${base} にないキーです（使われていない訳の可能性）` });
    }
    for (const [key, info] of tInfo) {
      const ref = bInfo.get(key);
      if (!info || !ref) continue; // 構文の誤り・キーの不足は別に出している
      const missing = [...ref.args.keys()].filter((k) => !info.args.has(k));
      const extra = [...info.args.keys()].filter((k) => !ref.args.has(k));
      const changed = [...ref.args.keys()].filter((k) => info.args.has(k) && info.args.get(k) !== ref.args.get(k));
      if (missing.length || extra.length || changed.length) {
        const parts = [
          missing.length ? `不足: ${missing.map((k) => `{${k}}`).join(' ')}` : '',
          extra.length ? `余分: ${extra.map((k) => `{${k}}`).join(' ')}` : '',
          changed.length ? `種類の違い: ${changed.map((k) => `${k}（${ref.args.get(k)} → ${info.args.get(k)}）`).join(' ')}` : '',
        ].filter(Boolean);
        issues.push({ locale, key, code: 'placeholder-mismatch', severity: 'error', message: `プレースホルダーが ${base} と違います。${parts.join(' / ')}（${base}: ${describeArgs(ref.args).join(' ') || 'なし'}）` });
      }
      const tagMissing = ref.tags.filter((x) => !info.tags.includes(x));
      const tagExtra = info.tags.filter((x) => !ref.tags.includes(x));
      if (tagMissing.length || tagExtra.length) {
        issues.push({ locale, key, code: 'tag-mismatch', severity: 'error', message: `タグが ${base} と違います。${[tagMissing.length ? `不足: ${tagMissing.map((x) => `<${x}>`).join(' ')}` : '', tagExtra.length ? `余分: ${tagExtra.map((x) => `<${x}>`).join(' ')}` : ''].filter(Boolean).join(' / ')}` });
      }
    }
  }
  const order: Record<IssueCode, number> = { syntax: 0, 'invalid-key': 1, 'type-mismatch': 2, missing: 3, 'placeholder-mismatch': 4, 'tag-mismatch': 5, extra: 6, empty: 7 };
  return issues.sort((x, y) => x.locale.localeCompare(y.locale) || order[x.code] - order[y.code] || x.key.localeCompare(y.key));
}

/** 人が読む一覧にする（CI のログ向け）。 */
export function formatIssues(issues: readonly MessageIssue[]): string {
  if (!issues.length) return 'メッセージの食い違いはありません。';
  const errors = issues.filter((i) => i.severity === 'error').length;
  return [
    ...issues.map((i) => `${i.severity === 'error' ? '✖' : '⚠'} [${i.locale}] ${i.key} (${i.code}): ${i.message}`),
    '',
    `エラー ${errors} 件・警告 ${issues.length - errors} 件`,
  ].join('\n');
}

/** CI を落とすか。strict なら警告でも落とす。 */
export function shouldFail(issues: readonly MessageIssue[], strict = false): boolean {
  return issues.some((i) => i.severity === 'error' || strict);
}
