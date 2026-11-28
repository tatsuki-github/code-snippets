/**
 * 日本語の並び替え（五十音順・自然順）。「file2 < file10」の自然順、カナの揺れ（ひらがな/カタカナ・全角/半角・濁点）の吸収、
 * 漢字は読み（ふりがな）を別に持たせて五十音で並べる。Intl.Collator（ICU）を使う。外部ライブラリ不要。
 * 注意: 漢字そのものの順序は ICU の既定（部首・画数）で、読み順にはならない。読みが要るなら reading を渡す。
 */
const collator = new Intl.Collator('ja', { numeric: true, sensitivity: 'base', ignorePunctuation: false });

/** 並び替え用の鍵: 全角英数→半角、カタカナ→ひらがな、小文字化、空白の圧縮（半角カナは NFKC で全角へ） */
export function sortKey(s: string): string {
  return s
    .normalize('NFKC')
    .replace(/[ァ-ヶ]/g, (c) => String.fromCharCode(c.charCodeAt(0) - 0x60))
    .toLowerCase()
    .replace(/\s+/g, ' ')
    .trim();
}
/** 日本語の自然順で比較（Array.sort に渡せる） */
export const compareJa = (a: string, b: string): number => collator.compare(sortKey(a), sortKey(b)) || (a < b ? -1 : a > b ? 1 : 0);

/**
 * 要素を五十音順に並べる。reading があれば読みで、無ければ表記で比べる（読みの無い漢字は ICU の既定順）。
 * 同じ読みは元の表記の順（安定）。元の配列は変更しない。
 */
export function sortJa<T>(items: T[], opts: { text: (x: T) => string; reading?: (x: T) => string | undefined; desc?: boolean }): T[] {
  const dir = opts.desc ? -1 : 1;
  return items
    .map((x, i) => ({ x, i, key: opts.reading?.(x) || opts.text(x) }))
    .sort((a, b) => dir * compareJa(a.key, b.key) || a.i - b.i)
    .map((e) => e.x);
}

const ROW_BOUNDS = 'あかさたなはまやらわ';
const ROW_NAMES = ['あ行', 'か行', 'さ行', 'た行', 'な行', 'は行', 'ま行', 'や行', 'ら行', 'わ行'];
const DAKUTEN = (c: string) => c.normalize('NFD').replace(/[゙゚]/g, '');
/** 見出し（あ行・か行…・A〜Z・0-9・その他）。名簿や用語集の索引に */
export function indexHeading(text: string): string {
  const k = sortKey(text);
  const c = DAKUTEN([...k][0] ?? '');
  if (!c) return 'その他';
  if (/[0-9]/.test(c)) return '0-9';
  if (/[a-z]/.test(c)) return c.toUpperCase();
  if (c >= 'ぁ' && c <= 'ん') {
    let row = 0;
    for (let i = 0; i < ROW_BOUNDS.length; i++) if (c >= ROW_BOUNDS[i]!) row = i;
    // や行（やゆよ）・わ行（わをん）の境は文字の並びで自然に決まる（ら行の「ろ」の次がわ）
    return ROW_NAMES[row]!;
  }
  return 'その他';
}
