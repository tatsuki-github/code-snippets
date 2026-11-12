/**
 * QR コードの生成（ISO/IEC 18004 のモデル 2）。外部ライブラリなしで、文字列やバイト列から白黒のマス目を作り、SVG にできる。
 * URL・会員証・受付票・決済の案内など、画面や帳票への埋め込みに使う。型番 1〜40、誤り訂正 L / M / Q / H、マスクは規格の評価で自動選択する。
 * 文字は UTF-8 のバイトモードで入れる（数字・英数字・漢字モードによる圧縮はしない。その分だけ型番が少し大きくなる）。
 * 読み取りは扱わない。マイクロ QR・構造的連接・ECI は非対応。「QR コード」は株式会社デンソーウェーブの登録商標。
 */
export type EccLevel = 'L' | 'M' | 'Q' | 'H';
export type QrOptions = {
  /** 誤り訂正（L 約 7% / M 約 15% / Q 約 25% / H 約 30% を復元できる）。既定は M。ロゴを重ねるなら H。 */
  ecc?: EccLevel;
  /** 型番の下限・上限（1〜40）。入らなければ例外。 */
  minVersion?: number;
  maxVersion?: number;
  /** マスクを固定する（0〜7）。省略すると最も読み取りやすいものを選ぶ。 */
  mask?: number;
};
export type QrCode = { version: number; ecc: EccLevel; mask: number; size: number; /** modules[y][x] が true なら黒。 */ modules: boolean[][] };
export class QrError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'QrError';
  }
}

const LEVELS: EccLevel[] = ['L', 'M', 'Q', 'H'];
const FORMAT_BITS: Record<EccLevel, number> = { L: 1, M: 0, Q: 3, H: 2 };
// 型番ごとの「1 ブロックあたりの誤り訂正語数」と「ブロック数」（添字 0 は使わない）
const ECC_PER_BLOCK: Record<EccLevel, number[]> = {
  L: [-1, 7, 10, 15, 20, 26, 18, 20, 24, 30, 18, 20, 24, 26, 30, 22, 24, 28, 30, 28, 28, 28, 28, 30, 30, 26, 28, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30],
  M: [-1, 10, 16, 26, 18, 24, 16, 18, 22, 22, 26, 30, 22, 22, 24, 24, 28, 28, 26, 26, 26, 26, 28, 28, 28, 28, 28, 28, 28, 28, 28, 28, 28, 28, 28, 28, 28, 28, 28, 28, 28],
  Q: [-1, 13, 22, 18, 26, 18, 24, 18, 22, 20, 24, 28, 26, 24, 20, 30, 24, 28, 28, 26, 30, 28, 30, 30, 30, 30, 28, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30],
  H: [-1, 17, 28, 22, 16, 22, 28, 26, 26, 24, 28, 24, 28, 22, 24, 24, 30, 28, 28, 26, 28, 30, 24, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30],
};
const BLOCKS: Record<EccLevel, number[]> = {
  L: [-1, 1, 1, 1, 1, 1, 2, 2, 2, 2, 4, 4, 4, 4, 4, 6, 6, 6, 6, 7, 8, 8, 9, 9, 10, 12, 12, 12, 13, 14, 15, 16, 17, 18, 19, 19, 20, 21, 22, 24, 25],
  M: [-1, 1, 1, 1, 2, 2, 4, 4, 4, 5, 5, 5, 8, 9, 9, 10, 10, 11, 13, 14, 16, 17, 17, 18, 20, 21, 23, 25, 26, 28, 29, 31, 33, 35, 37, 38, 40, 43, 45, 47, 49],
  Q: [-1, 1, 1, 2, 2, 4, 4, 6, 6, 8, 8, 8, 10, 12, 16, 12, 17, 16, 18, 21, 20, 23, 23, 25, 27, 29, 34, 34, 35, 38, 40, 43, 45, 48, 51, 53, 56, 59, 62, 65, 68],
  H: [-1, 1, 1, 2, 4, 4, 4, 5, 6, 8, 8, 11, 11, 16, 16, 18, 16, 19, 21, 25, 25, 25, 34, 30, 32, 35, 37, 40, 42, 45, 48, 51, 54, 57, 60, 63, 66, 70, 74, 77, 81],
};

/** 機能パターンを除いた、データに使えるマスの数（ビット）。 */
function rawDataModules(version: number): number {
  let n = (16 * version + 128) * version + 64;
  if (version >= 2) {
    const align = Math.floor(version / 7) + 2;
    n -= (25 * align - 10) * align - 55;
    if (version >= 7) n -= 36;
  }
  return n;
}
const dataCodewords = (version: number, ecc: EccLevel) => Math.floor(rawDataModules(version) / 8) - ECC_PER_BLOCK[ecc][version]! * BLOCKS[ecc][version]!;

/** その型番・誤り訂正で入れられるバイト数。 */
export function capacityBytes(version: number, ecc: EccLevel = 'M'): number {
  if (!Number.isInteger(version) || version < 1 || version > 40 || !LEVELS.includes(ecc)) throw new QrError('型番は 1〜40、誤り訂正は L / M / Q / H で指定してください');
  // モード指示 4 ビット + 文字数 8 または 16 ビット
  return Math.floor((dataCodewords(version, ecc) * 8 - 4 - (version < 10 ? 8 : 16)) / 8);
}

// ---- GF(256) のリード・ソロモン符号
function gfMul(x: number, y: number): number {
  let z = 0;
  for (let i = 7; i >= 0; i--) { z = (z << 1) ^ ((z >>> 7) * 0x11d); z ^= ((y >>> i) & 1) * x; }
  return z;
}
function rsDivisor(degree: number): number[] {
  const result = Array<number>(degree).fill(0);
  result[degree - 1] = 1;
  let root = 1;
  for (let i = 0; i < degree; i++) {
    for (let j = 0; j < degree; j++) { result[j] = gfMul(result[j]!, root); if (j + 1 < degree) result[j] = result[j]! ^ result[j + 1]!; }
    root = gfMul(root, 2);
  }
  return result;
}
function rsRemainder(data: number[], divisor: number[]): number[] {
  const result = divisor.map(() => 0);
  for (const b of data) {
    const factor = b ^ result.shift()!;
    result.push(0);
    divisor.forEach((coef, i) => { result[i] = result[i]! ^ gfMul(coef, factor); });
  }
  return result;
}

/** データ語をブロックに分けて誤り訂正語を付け、規格の順（列ごとに交互）に並べる。 */
function addEccAndInterleave(data: number[], version: number, ecc: EccLevel): number[] {
  const numBlocks = BLOCKS[ecc][version]!, blockEcc = ECC_PER_BLOCK[ecc][version]!;
  const raw = Math.floor(rawDataModules(version) / 8);
  const numShort = numBlocks - (raw % numBlocks), shortLen = Math.floor(raw / numBlocks);
  const divisor = rsDivisor(blockEcc);
  const blocks: number[][] = [];
  for (let i = 0, k = 0; i < numBlocks; i++) {
    const dat = data.slice(k, k + shortLen - blockEcc + (i < numShort ? 0 : 1));
    k += dat.length;
    const e = rsRemainder(dat, divisor);
    if (i < numShort) dat.push(0); // 短いブロックの穴（後で読み飛ばす）
    blocks.push(dat.concat(e));
  }
  const result: number[] = [];
  for (let i = 0; i < blocks[0]!.length; i++) blocks.forEach((block, j) => { if (i !== shortLen - blockEcc || j >= numShort) result.push(block[i]!); });
  return result;
}

function alignmentPositions(version: number): number[] {
  if (version === 1) return [];
  const n = Math.floor(version / 7) + 2;
  const step = version === 32 ? 26 : Math.ceil((version * 4 + 4) / (n * 2 - 2)) * 2;
  const result = [6];
  for (let pos = version * 4 + 10; result.length < n; pos -= step) result.splice(1, 0, pos);
  return result;
}

const MASKS: ((x: number, y: number) => boolean)[] = [
  (x, y) => (x + y) % 2 === 0, (_x, y) => y % 2 === 0, (x) => x % 3 === 0, (x, y) => (x + y) % 3 === 0,
  (x, y) => (Math.floor(x / 3) + Math.floor(y / 2)) % 2 === 0, (x, y) => ((x * y) % 2) + ((x * y) % 3) === 0,
  (x, y) => (((x * y) % 2) + ((x * y) % 3)) % 2 === 0, (x, y) => (((x + y) % 2) + ((x * y) % 3)) % 2 === 0,
];

/** 読み取りにくさの評価（規格の 4 項目）。小さいほどよい。 */
function penalty(m: boolean[][]): number {
  const size = m.length;
  let result = 0, dark = 0;
  const line = (get: (i: number, j: number) => boolean) => {
    for (let i = 0; i < size; i++) {
      let run = 0, color = false, history = 0;
      for (let j = 0; j < size; j++) {
        const c = get(i, j);
        if (c === color && j > 0) { run++; if (run === 5) result += 3; else if (run > 5) result++; } else { color = c; run = 1; }
        // 1:1:3:1:1 の並び（位置検出パターンに似た形）の前後に白 4 マス
        history = ((history << 1) | (c ? 1 : 0)) & 0x7ff;
        if (j >= 10 && (history === 0x05d || history === 0x5d0)) result += 40;
      }
    }
  };
  line((y, x) => m[y]![x]!);
  line((x, y) => m[y]![x]!);
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
    const c = m[y]![x]!;
    if (c) dark++;
    if (x + 1 < size && y + 1 < size && c === m[y]![x + 1] && c === m[y + 1]![x] && c === m[y + 1]![x + 1]) result += 3;
  }
  return result + (Math.ceil(Math.abs(dark * 20 - size * size * 10) / (size * size)) - 1) * 10;
}

function build(codewords: number[], version: number, ecc: EccLevel, fixedMask: number | undefined): QrCode {
  const size = version * 4 + 17;
  const modules = Array.from({ length: size }, () => Array<boolean>(size).fill(false));
  const reserved = Array.from({ length: size }, () => Array<boolean>(size).fill(false));
  const set = (x: number, y: number, dark: boolean) => { modules[y]![x] = dark; reserved[y]![x] = true; };

  for (let i = 0; i < size; i++) { set(6, i, i % 2 === 0); set(i, 6, i % 2 === 0); } // タイミング
  for (const [cx, cy] of [[3, 3], [size - 4, 3], [3, size - 4]] as const) // 位置検出（7×7 と周囲の白）
    for (let dy = -4; dy <= 4; dy++) for (let dx = -4; dx <= 4; dx++) {
      const x = cx + dx, y = cy + dy, d = Math.max(Math.abs(dx), Math.abs(dy));
      if (x >= 0 && x < size && y >= 0 && y < size) set(x, y, d !== 2 && d !== 4);
    }
  const align = alignmentPositions(version);
  align.forEach((cx, i) => align.forEach((cy, j) => {
    if ((i === 0 && j === 0) || (i === 0 && j === align.length - 1) || (i === align.length - 1 && j === 0)) return;
    for (let dy = -2; dy <= 2; dy++) for (let dx = -2; dx <= 2; dx++) set(cx + dx, cy + dy, Math.max(Math.abs(dx), Math.abs(dy)) !== 1);
  }));

  const drawFormat = (mask: number) => {
    const data = (FORMAT_BITS[ecc] << 3) | mask;
    let rem = data;
    for (let i = 0; i < 10; i++) rem = (rem << 1) ^ ((rem >>> 9) * 0x537);
    const bits = ((data << 10) | rem) ^ 0x5412;
    const bit = (i: number) => ((bits >>> i) & 1) !== 0;
    for (let i = 0; i <= 5; i++) set(8, i, bit(i));
    set(8, 7, bit(6)); set(8, 8, bit(7)); set(7, 8, bit(8));
    for (let i = 9; i < 15; i++) set(14 - i, 8, bit(i));
    for (let i = 0; i < 8; i++) set(size - 1 - i, 8, bit(i));
    for (let i = 8; i < 15; i++) set(8, size - 15 + i, bit(i));
    set(8, size - 8, true); // 常に黒
  };
  drawFormat(0); // 場所の確保
  if (version >= 7) {
    let rem = version;
    for (let i = 0; i < 12; i++) rem = (rem << 1) ^ ((rem >>> 11) * 0x1f25);
    const bits = (version << 12) | rem;
    for (let i = 0; i < 18; i++) {
      const a = size - 11 + (i % 3), b = Math.floor(i / 3), dark = ((bits >>> i) & 1) !== 0;
      set(a, b, dark); set(b, a, dark);
    }
  }

  // データを右下から 2 列ずつジグザグに置く
  let i = 0;
  for (let right = size - 1; right >= 1; right -= 2) {
    if (right === 6) right = 5;
    for (let v = 0; v < size; v++) for (let j = 0; j < 2; j++) {
      const x = right - j, y = ((right + 1) & 2) === 0 ? size - 1 - v : v;
      if (!reserved[y]![x] && i < codewords.length * 8) { modules[y]![x] = ((codewords[i >>> 3]! >>> (7 - (i & 7))) & 1) !== 0; i++; }
    }
  }

  const applyMask = (mask: number) => { for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) if (!reserved[y]![x] && MASKS[mask]!(x, y)) modules[y]![x] = !modules[y]![x]; };
  let mask = fixedMask ?? -1;
  if (mask < 0) {
    let best = Infinity;
    for (let k = 0; k < 8; k++) {
      applyMask(k); drawFormat(k);
      const p = penalty(modules);
      if (p < best) { best = p; mask = k; }
      applyMask(k); // 元に戻す（同じマスクをもう一度かけると戻る）
    }
  }
  applyMask(mask); drawFormat(mask);
  return { version, ecc, mask, size, modules };
}

/** 文字列（UTF-8）またはバイト列から QR コードを作る。入りきらない場合は例外。 */
export function encodeQr(input: string | Uint8Array, options: QrOptions = {}): QrCode {
  const ecc = options.ecc ?? 'M', min = options.minVersion ?? 1, max = options.maxVersion ?? 40;
  if (!LEVELS.includes(ecc)) throw new QrError('誤り訂正は L / M / Q / H で指定してください');
  if (!Number.isInteger(min) || !Number.isInteger(max) || min < 1 || max > 40 || min > max) throw new QrError('型番は 1〜40 の範囲で、minVersion ≦ maxVersion にしてください');
  if (options.mask !== undefined && (!Number.isInteger(options.mask) || options.mask < 0 || options.mask > 7)) throw new QrError('mask は 0〜7 で指定してください');
  if (typeof input === 'string' && /[\ud800-\udbff](?![\udc00-\udfff])|(?<![\ud800-\udbff])[\udc00-\udfff]/.test(input)) throw new QrError('文字列に対になっていないサロゲートが含まれています');
  const bytes = typeof input === 'string' ? new TextEncoder().encode(input) : input;
  let version = min;
  while (version <= max && capacityBytes(version, ecc) < bytes.length) version++;
  if (version > max) throw new QrError(`データが大きすぎます（${bytes.length} バイト。型番 ${max}・誤り訂正 ${ecc} の上限は ${capacityBytes(max, ecc)} バイト）`);

  const capacity = dataCodewords(version, ecc);
  const bits: number[] = [];
  const push = (value: number, length: number) => { for (let i = length - 1; i >= 0; i--) bits.push((value >>> i) & 1); };
  push(4, 4); // バイトモード
  push(bytes.length, version < 10 ? 8 : 16);
  for (const b of bytes) push(b, 8);
  push(0, Math.min(4, capacity * 8 - bits.length)); // 終端
  push(0, (8 - (bits.length % 8)) % 8);
  for (let pad = 0xec; bits.length < capacity * 8; pad ^= 0xec ^ 0x11) push(pad, 8);
  const data = Array.from({ length: capacity }, (_, k) => bits.slice(k * 8, k * 8 + 8).reduce((a, b) => (a << 1) | b, 0));
  return build(addEccAndInterleave(data, version, ecc), version, ecc, options.mask);
}

export type QrSvgOptions = { /** 1 マスの大きさ（px）。既定 4。 */ scale?: number; /** 周囲の余白（マス数）。規格は 4 以上。既定 4。 */ margin?: number; dark?: string; light?: string; /** 読み上げ用の説明。 */ title?: string };
const COLOR = /^#[0-9a-fA-F]{3,8}$/;

/** QR コードを SVG にする（黒マスを 1 本の path にまとめる。拡大しても崩れない）。 */
export function qrToSvg(qr: QrCode, options: QrSvgOptions = {}): string {
  const scale = options.scale ?? 4, margin = options.margin ?? 4, dark = options.dark ?? '#000000', light = options.light ?? '#ffffff';
  if (!Number.isInteger(margin) || margin < 0 || margin > 64 || !(scale > 0 && scale <= 100)) throw new QrError('scale は 0 より大きく 100 以下、margin は 0〜64 の整数で指定してください');
  if (!COLOR.test(dark) || !COLOR.test(light)) throw new QrError('色は #rrggbb の形式で指定してください');
  const total = qr.size + margin * 2;
  let d = '';
  qr.modules.forEach((row, y) => {
    for (let x = 0; x < row.length; x++) {
      if (!row[x]) continue;
      let end = x;
      while (end + 1 < row.length && row[end + 1]) end++;
      d += `M${x + margin} ${y + margin}h${end - x + 1}v1h-${end - x + 1}z`;
      x = end;
    }
  });
  const title = (options.title ?? 'QR コード').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${total} ${total}" width="${total * scale}" height="${total * scale}" role="img" shape-rendering="crispEdges"><title>${title}</title><rect width="${total}" height="${total}" fill="${light}"/><path d="${d}" fill="${dark}"/></svg>`;
}

/** 端末やログで確認するための文字表示（黒を ██、白を空白 2 つで表す）。 */
export const qrToText = (qr: QrCode, margin = 2) => {
  const blank = '  '.repeat(qr.size + margin * 2);
  return [...Array<string>(margin).fill(blank), ...qr.modules.map((row) => '  '.repeat(margin) + row.map((dark) => (dark ? '██' : '  ')).join('') + '  '.repeat(margin)), ...Array<string>(margin).fill(blank)].join('\n');
};
