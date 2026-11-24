/**
 * ストリーミング中の Markdown を、途中でも崩れずに表示できる形にする（AI チャットの逐次表示）
 *
 * 生成の途中では「**太字の途中」「```コードの途中」「[リンクの途中](https://exa」「表の見出しだけ」などの未完成な構文が
 * そのまま描画され、画面がちらつく・一瞬リンクやコードに化ける。stabilizeMarkdown は:
 * - 閉じていないコードフェンスを閉じる（中身はそのまま）。インラインコードの ` も閉じる
 * - 閉じていない **・*・__・_・~~ を閉じる（コードの中は数えない）
 * - 書きかけのリンク・画像（[text](url の途中）は、確定するまで文字だけにする
 * - 表は区切り行（|---|）が届くまで、見出し行を普通の段落として表示しない（保留）
 * - 末尾の書きかけの見出し記号（"#" だけ）やリストの記号だけの行は保留
 * 完成した文字列（done: true）はそのまま返す。描画はこの結果を既存の Markdown 部品へ渡す（HTML のサニタイズは描画側で行う）
 */

export interface StabilizeOptions {
  /** 生成が終わったか（終わったら手を加えない） */
  done?: boolean;
}

/** コードフェンスの外側にある行と、閉じていないフェンスを調べる */
function splitFences(text: string): { outside: string; openFence: string | null; fenceStart: number } {
  const lines = text.split('\n');
  let open: string | null = null;
  let start = -1;
  let pos = 0;
  for (const line of lines) {
    const m = /^ {0,3}(`{3,}|~{3,})/.exec(line);
    if (m) {
      if (!open) {
        open = m[1]!;
        start = pos;
      } else if (m[1]![0] === open[0] && m[1]!.length >= open.length && line.trim() === m[1]) {
        open = null;
        start = -1;
      }
    }
    pos += line.length + 1;
  }
  return { outside: open ? text.slice(0, start) : text, openFence: open, fenceStart: start };
}

/** インラインの強調・取り消し線・コードを閉じる（行ごと。インラインコードの中は数えない） */
function closeInline(text: string): string {
  // 最後の段落だけを見る（前の段落は確定している）
  const lastBreak = text.lastIndexOf('\n\n');
  const head = text.slice(0, lastBreak + 1);
  let tail = text.slice(lastBreak + 1);
  // インラインコード
  const ticks = tail.match(/`+/g) ?? [];
  const singles = ticks.filter((t) => t.length === 1).length;
  if (singles % 2 === 1) tail += '`';
  // コードの外側だけで記号を数える
  const outside = tail.replace(/`[^`]*`/g, '');
  const closers: string[] = [];
  for (const mark of ['**', '__', '~~']) {
    const re = new RegExp(mark.replace(/[*~]/g, '\\$&'), 'g');
    if (((outside.match(re) ?? []).length) % 2 === 1) closers.push(mark);
  }
  // 単独の * と _（** / __ を除いた残り。行頭のリスト記号 "* " と単語の中の _ は数えない）
  const singleStar = outside.replace(/\*\*/g, '').replace(/^\s*\* /gm, '').match(/\*/g)?.length ?? 0;
  if (singleStar % 2 === 1) closers.push('*');
  const singleUnder = outside.replace(/__/g, '').replace(/\w_\w/g, '').match(/_/g)?.length ?? 0;
  if (singleUnder % 2 === 1) closers.push('_');
  // 開いた順の逆に閉じる
  const order = closers.sort((a, b) => outside.lastIndexOf(b) - outside.lastIndexOf(a));
  let t = tail.replace(/\s+$/, '');
  for (const c of order) t += c;
  return head + t + (tail.match(/\s+$/)?.[0] ?? '');
}

export function stabilizeMarkdown(text: string, { done = false }: StabilizeOptions = {}): string {
  if (done) return text;
  const { outside, openFence } = splitFences(text);
  if (openFence) {
    // コードの途中: フェンスの外側は確定扱い、コードは閉じて表示
    const body = text.slice(outside.length);
    return `${outside}${body}${body.endsWith('\n') ? '' : '\n'}${openFence}`;
  }
  let t = text;
  // 書きかけのリンク・画像 [text](url → text
  t = t.replace(/(!?)\[([^\]\n]*)\]\([^)\n]*$/, (_, img: string, label: string) => (img ? '' : label));
  // 閉じていない [ は文字として残すが、直後の ( は無い。[text] だけで終わっている場合はそのまま
  // 書きかけの自動リンク <https://...
  t = t.replace(/<(https?:\/\/[^>\s]*)$/, '$1');
  // 最後の行が表の見出しだけ（区切り行がまだ）なら保留
  const lines = t.split('\n');
  const last = lines[lines.length - 1] ?? '';
  const prev = lines[lines.length - 2] ?? '';
  if (/^\s*\|.*\|?\s*$/.test(last) && !/^\s*\|?\s*:?-{3,}/.test(last) && !/^\s*\|/.test(prev)) lines.pop();
  else if (/^\s*\|?\s*:?-*\s*$/.test(last) && /^\s*\|/.test(prev) && !/^\s*\|?\s*:?-{3,}:?\s*(\|\s*:?-{3,}:?\s*)*\|?\s*$/.test(last)) {
    // 区切り行の途中（"|--"）: 見出しごと保留
    lines.pop();
    lines.pop();
  }
  // 記号だけの見出し・リスト・引用
  if (/^\s*(#{1,6}|[-*+]|\d+[.)]|>)\s*$/.test(lines[lines.length - 1] ?? '')) lines.pop();
  t = lines.join('\n');
  return closeInline(t);
}

/** 生成済みの全文と、前回表示した文字列から「確定して増えた部分」を返す（差分だけ描画したい場合） */
export function committedPrefix(text: string): string {
  // 最後の空行（段落の区切り）までは、後から変わらない
  const { outside, openFence } = splitFences(text);
  const base = openFence ? outside : text;
  const i = base.lastIndexOf('\n\n');
  return i < 0 ? '' : base.slice(0, i + 2);
}
