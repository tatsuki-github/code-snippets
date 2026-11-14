/**
 * ファイルの一括リネームと仕分けの「計画」を作る（実行しない。FsOp の一覧を返すので、fsPlan の applyPlan で dry-run → 実行する）。
 * - リネーム: 置換（正規表現可）・大文字小文字・拡張子・連番・日付・空白の整理・Windows で使えない文字の置換・全角英数の半角化・テンプレート。
 * - 仕分け: 拡張子の種類・更新日・サイズ・パターン（glob）でフォルダへ振り分ける（ルールを重ねると入れ子のフォルダになる）。
 * - 衝突（同じ名前になる・すでにある）は、エラー・番号をつける・飛ばす、から選ぶ。大文字小文字だけが違う名前も衝突として扱う。
 * - 玉突き（a→b と b→c）は実行順を並べ替え、入れ替え（a↔b）は一時的な名前を挟んで解決する。
 */
import type { FsOp } from './fsPlan';
import { globMatcher } from './fsScan';

export type RenameRule =
  | { type: 'replace'; find: string; with: string; /** 既定は最初の 1 か所だけ。 */ all?: boolean; regex?: boolean; ignoreCase?: boolean }
  /** 名前（拡張子を除く）の大文字小文字・区切り。 */
  | { type: 'case'; to: 'lower' | 'upper' | 'title' | 'kebab' | 'snake' }
  | { type: 'ext'; /** 拡張子を小文字にする。 */ lower?: boolean; /** 例: { jpeg: 'jpg' } */ map?: Record<string, string> }
  | { type: 'number'; start?: number; step?: number; pad?: number; position?: 'prefix' | 'suffix'; separator?: string }
  /** 更新日時（mtime）を入れる。format は YYYY MM DD HH mm ss。 */
  | { type: 'date'; format?: string; position?: 'prefix' | 'suffix'; separator?: string }
  | { type: 'trim' }
  /** Windows・macOS・Linux のどれでも使える名前にする（使えない文字は _、予約語・末尾のドット・長すぎる名前）。 */
  | { type: 'sanitize' }
  | { type: 'normalize'; form?: 'NFC' | 'NFKC' }
  /** {name} {ext}（ドットつき）{index} {date} {parent}（親フォルダ名）を使える。 */
  | { type: 'template'; template: string };
export type RenameItem = { path: string; mtimeMs?: number };
export type RenameOptions = {
  /** 衝突したとき。既定は error。 */
  onConflict?: 'error' | 'suffix' | 'skip';
  /** 同じフォルダにすでにあるほかのファイルのパス（これらと同じ名前にしない）。起点からの相対パス。 */
  existing?: Iterable<string>;
  /** 日付の時差（分）。日本は 540。既定 0（UTC）。 */
  tzOffsetMinutes?: number;
  /** 大文字小文字を区別しないファイルシステム（Windows・macOS）。既定 true（安全側）。 */
  caseInsensitive?: boolean;
};
export type RenamePlan = {
  ops: FsOp[];
  renames: { from: string; to: string }[];
  /** 変わらなかった・衝突で飛ばしたもの。 */
  skipped: { path: string; reason: string }[];
};
export class RenameError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'RenameError';
  }
}

const RESERVED = /^(con|prn|aux|nul|com[1-9]|lpt[1-9])$/i;
const bytes = (s: string) => new TextEncoder().encode(s).length;
export function splitName(path: string) {
  const slash = path.lastIndexOf('/');
  const dir = slash === -1 ? '' : path.slice(0, slash);
  const file = path.slice(slash + 1);
  const dot = file.lastIndexOf('.');
  return dot > 0 ? { dir, name: file.slice(0, dot), ext: file.slice(dot) } : { dir, name: file, ext: '' };
}
const join = (dir: string, name: string, ext: string) => (dir ? `${dir}/${name}${ext}` : `${name}${ext}`);
export function formatDate(ms: number, format: string, tzOffsetMinutes = 0): string {
  const d = new Date(ms + tzOffsetMinutes * 60_000);
  const two = (n: number) => String(n).padStart(2, '0');
  return format.replace(/YYYY|MM|DD|HH|mm|ss/g, (t) => ({ YYYY: String(d.getUTCFullYear()).padStart(4, '0'), MM: two(d.getUTCMonth() + 1), DD: two(d.getUTCDate()), HH: two(d.getUTCHours()), mm: two(d.getUTCMinutes()), ss: two(d.getUTCSeconds()) })[t]!);
}
/** どの OS でも使える名前にする。 */
export function sanitizeName(name: string, ext = ''): { name: string; ext: string } {
  const clean = (s: string) => s.replace(/[<>:"/\\|?*\u0000-\u001f\u007f]/g, '_');
  let n = clean(name).replace(/[. ]+$/, '');
  let e = clean(ext).replace(/[. ]+$/, '');
  if (e && !e.startsWith('.')) e = `.${e}`;
  if (!n) n = '_';
  if (RESERVED.test(n)) n = `_${n}`;
  while (bytes(n + e) > 240 && n.length > 1) n = [...n].slice(0, -1).join(''); // 255 バイトの制限に余裕を持たせる
  return { name: n, ext: e };
}
const naturalCompare = new Intl.Collator('ja', { numeric: true, sensitivity: 'base' }).compare;

function applyRule(rule: RenameRule, name: string, ext: string, ctx: { item: RenameItem; index: number; options: RenameOptions; total: number }): { name: string; ext: string } {
  switch (rule.type) {
    case 'replace': {
      if (!rule.find) throw new RenameError('置換する文字が空です');
      if (rule.regex) {
        if (rule.find.length > 200) throw new RenameError('正規表現が長すぎます（200 文字まで）');
        let re: RegExp;
        try {
          re = new RegExp(rule.find, `${rule.all ? 'g' : ''}${rule.ignoreCase ? 'i' : ''}u`);
        } catch (e) {
          throw new RenameError(`正規表現が不正です: ${(e as Error).message}`);
        }
        return { name: name.replace(re, rule.with), ext };
      }
      const hay = rule.ignoreCase ? name.toLowerCase() : name;
      const needle = rule.ignoreCase ? rule.find.toLowerCase() : rule.find;
      let out = '';
      let from = 0;
      for (let at = hay.indexOf(needle); at !== -1; at = hay.indexOf(needle, from)) {
        out += name.slice(from, at) + rule.with;
        from = at + needle.length;
        if (!rule.all) break;
      }
      return { name: out + name.slice(from), ext };
    }
    case 'case': {
      const words = (s: string) => s.replace(/([a-z0-9])([A-Z])/g, '$1 $2').split(/[\s_-]+/).filter(Boolean);
      return {
        name: rule.to === 'lower' ? name.toLowerCase() : rule.to === 'upper' ? name.toUpperCase() : rule.to === 'title' ? name.toLowerCase().replace(/(^|[\s_-])([a-z])/g, (_, a: string, b: string) => a + b.toUpperCase()) : rule.to === 'kebab' ? words(name).join('-').toLowerCase() : words(name).join('_').toLowerCase(),
        ext,
      };
    }
    case 'ext': {
      let e = ext;
      const bare = e.slice(1);
      const mapped = rule.map?.[bare.toLowerCase()] ?? rule.map?.[bare];
      if (mapped !== undefined) e = mapped ? `.${mapped.replace(/^\./, '')}` : '';
      if (rule.lower) e = e.toLowerCase();
      return { name, ext: e };
    }
    case 'number': {
      const n = (rule.start ?? 1) + ctx.index * (rule.step ?? 1);
      const num = String(n).padStart(rule.pad ?? 0, '0');
      const sep = rule.separator ?? '_';
      return { name: rule.position === 'suffix' ? `${name}${sep}${num}` : `${num}${sep}${name}`, ext };
    }
    case 'date': {
      if (ctx.item.mtimeMs === undefined) throw new RenameError(`更新日時（mtimeMs）がありません: ${ctx.item.path}`);
      const d = formatDate(ctx.item.mtimeMs, rule.format ?? 'YYYYMMDD', ctx.options.tzOffsetMinutes);
      const sep = rule.separator ?? '_';
      return { name: rule.position === 'suffix' ? `${name}${sep}${d}` : `${d}${sep}${name}`, ext };
    }
    case 'trim':
      return { name: name.replace(/[\s　]+/g, ' ').trim(), ext };
    case 'sanitize':
      return sanitizeName(name, ext);
    case 'normalize':
      return { name: name.normalize(rule.form ?? 'NFC'), ext: ext.normalize(rule.form ?? 'NFC') };
    case 'template': {
      const slash = ctx.item.path.lastIndexOf('/');
      const parent = slash === -1 ? '' : ctx.item.path.slice(0, slash).split('/').pop()!;
      const out = rule.template.replace(/\{(name|ext|index|date|parent)\}/g, (_, k: string) => (k === 'name' ? name : k === 'ext' ? ext : k === 'index' ? String(ctx.index + 1) : k === 'parent' ? parent : ctx.item.mtimeMs === undefined ? '' : formatDate(ctx.item.mtimeMs, 'YYYYMMDD', ctx.options.tzOffsetMinutes)));
      const t = splitName(out);
      return { name: t.name, ext: t.ext };
    }
  }
}

/** 重複を避けた名前（name (2).ext）にする。 */
function suffixed(path: string, taken: (p: string) => boolean): string {
  const { dir, name, ext } = splitName(path);
  for (let i = 2; i < 10_000; i++) {
    const p = join(dir, `${name} (${i})`, ext);
    if (!taken(p)) return p;
  }
  throw new RenameError(`重複しない名前を作れませんでした: ${path}`);
}

type Want = { from: string; to: string };
/**
 * 全員の希望の名前から、衝突のない移動の一覧を決める。
 * 動かないファイル（名前が変わらない・衝突で飛ばした）の場所には、ほかのファイルを入れない。
 * 飛ばしたことで別のファイルの行き先がふさがる場合があるので、安定するまで繰り返す。
 */
function resolveConflicts(wants: readonly Want[], occupied: ReadonlySet<string>, mode: 'error' | 'suffix' | 'skip', fold: (s: string) => string): { pairs: Want[]; skipped: RenamePlan['skipped'] } {
  const skipped: RenamePlan['skipped'] = [];
  const fixed = new Map<string, string>(); // 動かないファイルの場所 → そのパス
  for (const w of wants) if (w.to === w.from) fixed.set(fold(w.from), w.from);
  for (const w of wants) if (w.to === w.from) skipped.push({ path: w.from, reason: '変わりません' });
  const sources = new Set(wants.map((w) => fold(w.from)));
  let movers = wants.filter((w) => w.to !== w.from);
  for (let round = 0; round < movers.length + 2; round++) {
    const claimed = new Map<string, string>(fixed);
    const pairs: Want[] = [];
    const dropped: Want[] = [];
    for (const w of movers) {
      const clash = (p: string) => occupied.has(fold(p)) || (claimed.has(fold(p)) && claimed.get(fold(p)) !== w.from);
      let to = w.to;
      if (clash(to)) {
        if (mode === 'error') throw new RenameError(`名前が重複します: ${w.from} → ${to}（${occupied.has(fold(to)) ? '同じ名前のファイルがあります' : `${claimed.get(fold(to))} も同じ名前になります`}）`);
        if (mode === 'skip') {
          dropped.push(w);
          continue;
        }
        to = suffixed(to, (p) => clash(p) || sources.has(fold(p)));
      }
      claimed.set(fold(to), w.from);
      pairs.push({ from: w.from, to });
    }
    if (!dropped.length) return { pairs, skipped };
    for (const w of dropped) {
      fixed.set(fold(w.from), w.from);
      skipped.push({ path: w.from, reason: `名前が重複します: ${w.to}` });
    }
    movers = movers.filter((w) => !dropped.includes(w));
  }
  throw new RenameError('衝突を解決できませんでした');
}

/** 名前の変更の組を、実行できる順序の move の一覧にする（玉突きは順序で、入れ替え・輪は一時的な名前を挟んで解決する）。 */
export function orderMoves(pairs: { from: string; to: string }[], fold: (s: string) => string): FsOp[] {
  const ops: FsOp[] = [];
  const pending = new Map(pairs.map((p) => [fold(p.from), p]));
  const targetBusy = (to: string, self: string) => pending.has(fold(to)) && fold(to) !== self; // 先が、まだ動いていないほかのファイルの元の場所
  let guard = pairs.length * 2 + 10;
  const temps: { tmp: string; to: string }[] = [];
  while (pending.size && guard-- > 0) {
    let progressed = false;
    for (const [key, p] of [...pending]) {
      if (!targetBusy(p.to, key)) {
        ops.push({ op: 'move', from: p.from, to: p.to });
        pending.delete(key);
        progressed = true;
      }
    }
    if (!progressed) {
      // 輪になっている（a→b→a）。1 つを一時的な名前へ逃がして輪を切る
      const [key, p] = pending.entries().next().value!;
      const { dir, name, ext } = splitName(p.from);
      const tmp = join(dir, `${name}.fsplan-tmp-${temps.length + 1}`, ext);
      ops.push({ op: 'move', from: p.from, to: tmp });
      temps.push({ tmp, to: p.to });
      pending.delete(key);
    }
  }
  if (pending.size) throw new RenameError('名前の入れ替えを解決できませんでした');
  for (const t of temps) ops.push({ op: 'move', from: t.tmp, to: t.to });
  return ops;
}

/** リネームの計画を作る。 */
export function planRename(items: readonly RenameItem[], rules: readonly RenameRule[], options: RenameOptions = {}): RenamePlan {
  if (!rules.length) throw new RenameError('ルールが空です');
  const fold = (s: string) => (options.caseInsensitive === false ? s.normalize('NFC') : s.normalize('NFC').toLowerCase());
  const sorted = [...items].sort((a, b) => naturalCompare(a.path, b.path));
  const sources = new Set<string>();
  for (const item of sorted) {
    if (sources.has(fold(item.path))) throw new RenameError(`同じパスが重複しています: ${item.path}`);
    sources.add(fold(item.path));
  }
  const occupied = new Set([...(options.existing ?? [])].map(fold).filter((p) => !sources.has(p))); // 動かないほかのファイル
  const wants: Want[] = sorted.map((item, index) => {
    const { dir, name, ext } = splitName(item.path);
    let cur = { name, ext };
    for (const rule of rules) cur = applyRule(rule, cur.name, cur.ext, { item, index, options, total: sorted.length });
    if (!cur.name || /[/\\\0]/.test(cur.name + cur.ext) || cur.name === '.' || cur.name === '..') throw new RenameError(`新しい名前が不正です: ${item.path} → ${JSON.stringify(cur.name + cur.ext)}`);
    return { from: item.path, to: join(dir, cur.name, cur.ext) };
  });
  const { pairs, skipped } = resolveConflicts(wants, occupied, options.onConflict ?? 'error', fold);
  return { ops: orderMoves(pairs, fold), renames: pairs, skipped };
}

// ---- 仕分け
export type SortItem = { path: string; size?: number; mtimeMs?: number };
export type SortRule =
  /** 拡張子の種類のフォルダへ。map を渡すと、フォルダ名 → 拡張子の一覧を置き換える。 */
  | { by: 'extension'; map?: Record<string, readonly string[]>; other?: string }
  /** 更新日のフォルダへ（既定 YYYY/MM）。 */
  | { by: 'date'; format?: string }
  /** サイズの区分（max 以下の最初の区分）。 */
  | { by: 'size'; classes: readonly { max: number; folder: string }[]; rest: string }
  /** glob（ファイル名だけの glob はどの深さでも、'/' を含むものは相対パス全体）に一致したらそのフォルダへ。 */
  | { by: 'pattern'; patterns: readonly { glob: string; folder: string }[]; other?: string };
export const DEFAULT_CATEGORIES: Record<string, readonly string[]> = {
  画像: ['jpg', 'jpeg', 'png', 'gif', 'webp', 'heic', 'bmp', 'svg', 'tif', 'tiff', 'raw'],
  文書: ['pdf', 'doc', 'docx', 'txt', 'md', 'rtf', 'odt', 'pages'],
  表計算: ['xls', 'xlsx', 'csv', 'ods', 'numbers'],
  プレゼン: ['ppt', 'pptx', 'key', 'odp'],
  動画: ['mp4', 'mov', 'avi', 'mkv', 'wmv', 'webm'],
  音声: ['mp3', 'wav', 'm4a', 'flac', 'aac', 'ogg'],
  圧縮: ['zip', 'rar', '7z', 'tar', 'gz', 'tgz', 'bz2', 'xz'],
  プログラム: ['js', 'ts', 'py', 'java', 'c', 'cpp', 'go', 'rs', 'rb', 'php', 'sh', 'json', 'html', 'css'],
};
export type SortOptions = RenameOptions & {
  /** 仕分け先の起点（起点からの相対パス）。既定は ''（起点の直下にフォルダを作る）。 */
  baseDir?: string;
  /** 元のフォルダ構成を無視して、ファイル名だけを移す（既定 true）。false なら元のパスを仕分け先の下に残す。 */
  flatten?: boolean;
};
function folderFor(rule: SortRule, item: SortItem, options: SortOptions): string {
  const clean = (s: string) => sanitizeName(s).name;
  if (rule.by === 'extension') {
    const ext = splitName(item.path).ext.slice(1).toLowerCase();
    const map = rule.map ?? DEFAULT_CATEGORIES;
    for (const [folder, exts] of Object.entries(map)) if (exts.includes(ext)) return clean(folder);
    return clean(rule.other ?? 'その他');
  }
  if (rule.by === 'date') {
    if (item.mtimeMs === undefined) throw new RenameError(`更新日時（mtimeMs）がありません: ${item.path}`);
    return formatDate(item.mtimeMs, rule.format ?? 'YYYY/MM', options.tzOffsetMinutes).split('/').map(clean).join('/');
  }
  if (rule.by === 'size') {
    if (item.size === undefined) throw new RenameError(`サイズ（size）がありません: ${item.path}`);
    return clean([...rule.classes].sort((a, b) => a.max - b.max).find((c) => item.size! <= c.max)?.folder ?? rule.rest);
  }
  for (const p of rule.patterns) {
    const m = globMatcher(p.glob, true);
    if (m(p.glob.includes('/') ? item.path : item.path.slice(item.path.lastIndexOf('/') + 1))) return p.folder.split('/').map(clean).join('/');
  }
  return clean(rule.other ?? 'その他');
}
/** 仕分けの計画を作る（フォルダは移動時に自動で作られる）。すでに正しいフォルダにあるファイルは動かさない。 */
export function planSort(items: readonly SortItem[], rules: readonly SortRule[], options: SortOptions = {}): RenamePlan {
  if (!rules.length) throw new RenameError('ルールが空です');
  const base = options.baseDir?.replace(/^\/+|\/+$/g, '') ?? '';
  const fold = (s: string) => (options.caseInsensitive === false ? s.normalize('NFC') : s.normalize('NFC').toLowerCase());
  const sorted = [...items].sort((a, b) => naturalCompare(a.path, b.path));
  const sources = new Set(sorted.map((i) => fold(i.path)));
  const occupied = new Set([...(options.existing ?? [])].map(fold).filter((p) => !sources.has(p)));
  const wants: Want[] = sorted.map((item) => {
    const folder = rules.map((r) => folderFor(r, item, options)).join('/');
    const rest = options.flatten === false ? item.path : item.path.slice(item.path.lastIndexOf('/') + 1);
    return { from: item.path, to: [base, folder, rest].filter(Boolean).join('/') };
  });
  const { pairs, skipped } = resolveConflicts(wants, occupied, options.onConflict ?? 'error', fold);
  for (const k of skipped) if (k.reason === '変わりません') k.reason = 'すでに正しい場所にあります';
  return { ops: orderMoves(pairs, fold), renames: pairs, skipped };
}
