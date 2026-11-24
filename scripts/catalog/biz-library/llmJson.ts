/**
 * LLM が返した「ほぼ JSON」の修復と、ストリーミング途中の JSON の読み取り
 *
 * - repairJson: コードフェンス（```json）・前後の説明文・末尾のカンマ・シングルクォート・クォートの無いキー・
 *   // や /* *\/ のコメント・True/False/None・NaN/Infinity・閉じ忘れの括弧と文字列を直して JSON.parse できる形にする。
 *   直した内容を fixes で返す（直しすぎに気付けるように）。直せなければ例外
 * - parsePartialJson: 生成途中の JSON（ストリーミングのツール引数・構造化出力）から、その時点で確定している部分だけを取り出す。
 *   途中の文字列は「途中まで」を入れるか捨てるかを選べる。画面に少しずつ表示する用途向け
 * - 構造化出力（output_config.format / strict ツール）が使えるならそちらを優先し、これは古いモデル・他社 API・途中経過の表示に使う
 */

export class JsonRepairError extends Error {
  constructor(message: string, readonly input: string) {
    super(message);
    this.name = 'JsonRepairError';
  }
}

/** 文章の中から JSON らしい部分（最初の { か [ から）を取り出す。コードフェンスを優先 */
export function extractJsonCandidate(text: string): string {
  const fence = /```(?:json|JSON|javascript|js)?\s*\n([\s\S]*?)(?:\n```|$)/.exec(text);
  if (fence) return fence[1]!.trim();
  const start = text.search(/[{[]/);
  if (start < 0) return text.trim();
  // 対応する閉じ括弧で終わらせる（文字列の中の括弧は数えない）。最後まで閉じなければ末尾まで
  let depth = 0;
  let inStr: string | null = null;
  for (let i = start; i < text.length; i++) {
    const c = text[i]!;
    if (inStr) {
      if (c === '\\') i++;
      else if (c === inStr) inStr = null;
      continue;
    }
    if (c === '"' || c === "'") inStr = c;
    else if (c === '{' || c === '[') depth++;
    else if (c === '}' || c === ']') {
      depth--;
      if (depth === 0) return text.slice(start, i + 1);
    }
  }
  return text.slice(start).trim();
}

/**
 * 1 文字ずつ読みながら正しい JSON を書き出す。文字列の中は触らず、外側だけを直す。
 * close: true なら最後に開いたままの文字列・括弧を閉じる
 */
function rewrite(src: string, fixes: Set<string>, close: boolean): string {
  let out = '';
  const stack: ('{' | '[')[] = [];
  let i = 0;
  const n = src.length;
  const lastSignificant = () => {
    let j = out.length - 1;
    while (j >= 0 && /\s/.test(out[j]!)) j--;
    return j >= 0 ? out[j]! : '';
  };
  const dropTrailingComma = () => {
    let j = out.length - 1;
    while (j >= 0 && /\s/.test(out[j]!)) j--;
    if (out[j] === ',') {
      out = out.slice(0, j) + out.slice(j + 1);
      fixes.add('末尾のカンマを削除');
    }
  };
  while (i < n) {
    const c = src[i]!;
    // 値の後にカンマが抜けている（"a" "b" / } { / 1 2）ところを補う。数字・語は空白を挟んだときだけ
    if (stack.length && /["'{[0-9A-Za-z_$-]/.test(c)) {
      const prev = lastSignificant();
      if ('"}]'.includes(prev) || (/[0-9el]/.test(prev) && /\s$/.test(out))) {
        // 次がキー（… : ）でも値でも、前の値との間にはカンマが要る
        out += ',';
        fixes.add('抜けていたカンマを補った');
      }
    }
    // コメント
    if (c === '/' && src[i + 1] === '/') {
      while (i < n && src[i] !== '\n') i++;
      fixes.add('コメントを削除');
      continue;
    }
    if (c === '/' && src[i + 1] === '*') {
      const end = src.indexOf('*/', i + 2);
      i = end < 0 ? n : end + 2;
      fixes.add('コメントを削除');
      continue;
    }
    // 文字列（' も " として書き直す）
    if (c === '"' || c === "'") {
      if (c === "'") fixes.add('シングルクォートを二重引用符に');
      let s = '"';
      i++;
      let closed = false;
      while (i < n) {
        const d = src[i]!;
        if (d === '\\') {
          const e = src[i + 1];
          if (e === undefined) break;
          // \' は JSON に無いので ' にする
          s += e === "'" ? "'" : d + e;
          i += 2;
          continue;
        }
        if (d === c) {
          closed = true;
          i++;
          break;
        }
        if (d === '"') s += '\\"';
        else if (d === '\n') {
          s += '\\n';
          fixes.add('文字列内の改行をエスケープ');
        } else if (d === '\t') s += '\\t';
        else s += d;
        i++;
      }
      if (!closed) {
        if (!close) return out + s; // 途中まで（呼び出し側で扱う）
        fixes.add('閉じていない文字列を閉じた');
        // 末尾が途中のエスケープ（\u12 など）なら削る
        s = s.replace(/\\u[0-9a-fA-F]{0,3}$|\\$/, '');
      }
      out += `${s}"`;
      continue;
    }
    if (c === '{' || c === '[') {
      stack.push(c);
      out += c;
      i++;
      continue;
    }
    if (c === '}' || c === ']') {
      const want = c === '}' ? '{' : '[';
      if (stack[stack.length - 1] !== want) {
        i++; // 対応しない閉じ括弧は捨てる
        fixes.add('対応しない閉じ括弧を削除');
        continue;
      }
      dropTrailingComma();
      stack.pop();
      out += c;
      i++;
      continue;
    }
    // クォートの無いキーや、True / None などの語
    if (/[A-Za-z_$À-￿]/.test(c)) {
      let j = i;
      while (j < n && /[A-Za-z0-9_$À-￿-]/.test(src[j]!)) j++;
      const word = src.slice(i, j);
      let k = j;
      while (k < n && /\s/.test(src[k]!)) k++;
      const isKey = stack[stack.length - 1] === '{' && src[k] === ':' && /[{,]/.test(lastSignificant());
      if (isKey) {
        out += JSON.stringify(word);
        fixes.add('キーを引用符で囲んだ');
      } else {
        const map: Record<string, string> = { True: 'true', False: 'false', None: 'null', NaN: 'null', Infinity: 'null', undefined: 'null', nil: 'null' };
        if (word in map) {
          out += map[word];
          fixes.add(`${word} を ${map[word]} に`);
        } else if (word === 'true' || word === 'false' || word === 'null') out += word;
        else throw new JsonRepairError(`値として読めない語があります: ${word}`, src);
      }
      i = j;
      continue;
    }
    if (c === '-' && src.startsWith('-Infinity', i)) {
      out += 'null';
      fixes.add('-Infinity を null に');
      i += 9;
      continue;
    }
    out += c;
    i++;
  }
  if (close) {
    // 末尾がキーだけ・コロンだけ・カンマで終わっている場合は落とす
    out = out.replace(/,\s*$/, '');
    if (/:\s*$/.test(out)) {
      out = out.replace(/,?\s*"(?:[^"\\]|\\.)*"\s*:\s*$/, '');
      fixes.add('値の無いキーを削除');
    }
    // 値の無いキーだけで終わっている（{"a": 1, "b"）
    if (stack[stack.length - 1] === '{') out = out.replace(/([{,])\s*"(?:[^"\\]|\\.)*"\s*$/, '$1');
    while (stack.length) {
      out = out.replace(/,\s*$/, '');
      out += stack.pop() === '{' ? '}' : ']';
      fixes.add('閉じていない括弧を閉じた');
    }
  }
  return out;
}

export function repairJson<T = unknown>(text: string): { value: T; fixes: string[] } {
  const candidate = extractJsonCandidate(text);
  try {
    return { value: JSON.parse(candidate) as T, fixes: candidate === text.trim() ? [] : ['前後の文章・コードフェンスを除いた'] };
  } catch {
    // 直す
  }
  const fixes = new Set<string>();
  if (candidate !== text.trim()) fixes.add('前後の文章・コードフェンスを除いた');
  const fixed = rewrite(candidate, fixes, true);
  try {
    return { value: JSON.parse(fixed) as T, fixes: [...fixes] };
  } catch (e) {
    throw new JsonRepairError(`JSON に直せませんでした: ${(e as Error).message}`, text);
  }
}

/**
 * 生成途中の JSON から、確定した部分を取り出す。
 * partialStrings: true なら途中の文字列も途中まで入れる（表示用）。false なら途中の文字列のキーは入れない
 */
export function parsePartialJson<T = unknown>(text: string, { partialStrings = true }: { partialStrings?: boolean } = {}): T | undefined {
  const src = extractJsonCandidate(text);
  if (!src.trim()) return undefined;
  const fixes = new Set<string>();
  // 途中の数値・語（tr, fals, 12., 1e）は確定していないので、読む前に落とす
  const trimmed = src.replace(/(?<=[:[,]\s*)(-?\d*\.|-|-?\d+[eE][+-]?|t|tr|tru|f|fa|fal|fals|n|nu|nul)$/, '');
  let body = rewrite(trimmed, fixes, false);
  // 途中の文字列で終わっている
  const openStr = /"(?:[^"\\]|\\.)*$/.exec(body);
  const inString = (body.match(/(?<!\\)(?:\\\\)*"/g)?.length ?? 0) % 2 === 1;
  if (inString && openStr) {
    if (partialStrings) body = body.replace(/\\u[0-9a-fA-F]{0,3}$|\\$/, '') + '"';
    else body = body.slice(0, openStr.index);
  }
  try {
    return rewriteClose(body) as T;
  } catch {
    return undefined;
  }
}

function rewriteClose(body: string): unknown {
  const fixes = new Set<string>();
  return JSON.parse(rewrite(body, fixes, true));
}
