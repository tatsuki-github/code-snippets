// Parquet ファイルの読み取り（フラットな表）: Thrift のフッター・RLE / ビットパック・辞書・DELTA 系・BYTE_STREAM_SPLIT、圧縮は snappy・gzip・brotli・zstd・lz4_raw・無圧縮。外部ライブラリなし。
import { open } from 'node:fs/promises';
import { brotliDecompressSync, gunzipSync } from 'node:zlib';
import * as zlib from 'node:zlib';

export class ParquetError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'ParquetError';
  }
}
const fail = (m: string): never => {
  throw new ParquetError(m);
};
/** 壊れた入力で起こりうる想定外の例外（範囲外の読み取り・圧縮ライブラリの例外など）を、すべて ParquetError にする。 */
const guard = <T,>(fn: () => T): T => {
  try {
    return fn();
  } catch (e) {
    if (e instanceof ParquetError) throw e;
    throw new ParquetError(`ファイルが壊れています: ${(e as Error).message ?? String(e)}`);
  }
};

// ================================================================ Thrift の compact protocol
type TValue = number | bigint | boolean | Uint8Array | TValue[] | TStruct;
interface TStruct {
  [fieldId: number]: TValue;
}
class Thrift {
  pos: number;
  constructor(readonly b: Uint8Array, start = 0, readonly depthLimit = 32) {
    this.pos = start;
  }
  byte(): number {
    if (this.pos >= this.b.length) fail('Thrift: データが途中で終わっています');
    return this.b[this.pos++]!;
  }
  varint(): bigint {
    let r = 0n;
    let shift = 0n;
    for (let i = 0; i < 10; i++) {
      const c = this.byte();
      r |= BigInt(c & 0x7f) << shift;
      if (!(c & 0x80)) return r;
      shift += 7n;
    }
    return fail('Thrift: 数値が長すぎます');
  }
  zigzag(): bigint {
    const v = this.varint();
    return (v >> 1n) ^ -(v & 1n);
  }
  bytes(n: number): Uint8Array {
    if (n < 0 || this.pos + n > this.b.length) fail('Thrift: 長さが範囲外です');
    const s = this.b.subarray(this.pos, this.pos + n);
    this.pos += n;
    return s;
  }
  value(type: number, depth: number): TValue {
    if (depth > this.depthLimit) fail('Thrift: 入れ子が深すぎます');
    switch (type) {
      case 1: return true;
      case 2: return false;
      case 3: return (this.byte() << 24) >> 24;
      case 4: case 5: return Number(this.zigzag());
      case 6: { const v = this.zigzag(); return v >= BigInt(Number.MIN_SAFE_INTEGER) && v <= BigInt(Number.MAX_SAFE_INTEGER) ? Number(v) : v; }
      case 7: { const d = new DataView(this.b.buffer, this.b.byteOffset + this.pos, 8).getFloat64(0, true); this.pos += 8; return d; }
      case 8: return this.bytes(Number(this.varint()));
      case 9: case 10: {
        const h = this.byte();
        let size = h >> 4;
        const et = h & 0x0f;
        if (size === 15) size = Number(this.varint());
        if (size > this.b.length) fail('Thrift: リストが大きすぎます');
        const out: TValue[] = [];
        for (let i = 0; i < size; i++) out.push(et === 1 || et === 2 ? this.byte() === 1 : this.value(et, depth + 1));
        return out;
      }
      case 12: return this.struct(depth + 1);
      default: return fail(`Thrift: 未対応の型です: ${type}`);
    }
  }
  struct(depth = 0): TStruct {
    const s: TStruct = {};
    let last = 0;
    for (;;) {
      const h = this.byte();
      if (h === 0) return s;
      const type = h & 0x0f;
      const delta = h >> 4;
      last = delta === 0 ? Number(this.zigzag()) : last + delta;
      s[last] = type === 1 ? true : type === 2 ? false : this.value(type, depth);
    }
  }
}

// ================================================================ 圧縮
const MAX_BYTES = 512 * 1024 * 1024;
/** Snappy（ブロック形式）の展開。宣言された長さを検査し、範囲外の参照・長さの不一致はエラー。 */
export const snappyDecompress = (src: Uint8Array, maxBytes = MAX_BYTES): Uint8Array => {
  let p = 0;
  let len = 0;
  for (let shift = 0; ; shift += 7) {
    if (p >= src.length || shift > 28) fail('snappy: 長さの宣言が正しくありません');
    const c = src[p++]!;
    len += (c & 0x7f) * 2 ** shift;
    if (!(c & 0x80)) break;
  }
  if (len > maxBytes) fail(`snappy: 展開後のサイズが上限を超えます（${len}）`);
  const out = new Uint8Array(len);
  let o = 0;
  while (p < src.length) {
    const tag = src[p++]!;
    const kind = tag & 3;
    if (kind === 0) {
      let n = tag >> 2;
      if (n >= 60) {
        const extra = n - 59;
        if (p + extra > src.length) fail('snappy: データが途中で終わっています');
        n = 0;
        for (let i = 0; i < extra; i++) n += src[p + i]! * 2 ** (8 * i);
        p += extra;
      }
      n += 1;
      if (p + n > src.length || o + n > len) fail('snappy: リテラルが範囲外です');
      out.set(src.subarray(p, p + n), o);
      p += n;
      o += n;
    } else {
      let n: number;
      let off: number;
      if (kind === 1) {
        n = ((tag >> 2) & 7) + 4;
        if (p >= src.length) fail('snappy: データが途中で終わっています');
        off = ((tag >> 5) << 8) | src[p++]!;
      } else if (kind === 2) {
        n = (tag >> 2) + 1;
        if (p + 2 > src.length) fail('snappy: データが途中で終わっています');
        off = src[p]! | (src[p + 1]! << 8);
        p += 2;
      } else {
        n = (tag >> 2) + 1;
        if (p + 4 > src.length) fail('snappy: データが途中で終わっています');
        off = (src[p]! | (src[p + 1]! << 8) | (src[p + 2]! << 16) | (src[p + 3]! << 24)) >>> 0;
        p += 4;
      }
      if (off === 0 || off > o || o + n > len) fail('snappy: コピーの参照が範囲外です');
      for (let i = 0; i < n; i++) out[o + i] = out[o - off + i]!; // 重なるコピーがあるので 1 バイトずつ
      o += n;
    }
  }
  if (o !== len) fail('snappy: 展開後の長さが宣言と一致しません');
  return out;
};
/** LZ4 のブロック形式（Parquet の LZ4_RAW）の展開。 */
export const lz4BlockDecompress = (src: Uint8Array, outLen: number, maxBytes = MAX_BYTES): Uint8Array => {
  if (outLen > maxBytes) fail('lz4: 展開後のサイズが上限を超えます');
  const out = new Uint8Array(outLen);
  let p = 0;
  let o = 0;
  while (p < src.length) {
    const token = src[p++]!;
    let lit = token >> 4;
    if (lit === 15) {
      let c: number;
      do {
        if (p >= src.length) fail('lz4: データが途中で終わっています');
        c = src[p++]!;
        lit += c;
      } while (c === 255);
    }
    if (p + lit > src.length || o + lit > outLen) fail('lz4: リテラルが範囲外です');
    out.set(src.subarray(p, p + lit), o);
    p += lit;
    o += lit;
    if (p >= src.length) break;
    if (p + 2 > src.length) fail('lz4: データが途中で終わっています');
    const off = src[p]! | (src[p + 1]! << 8);
    p += 2;
    let ml = token & 15;
    if (ml === 15) {
      let c: number;
      do {
        if (p >= src.length) fail('lz4: データが途中で終わっています');
        c = src[p++]!;
        ml += c;
      } while (c === 255);
    }
    ml += 4;
    if (off === 0 || off > o || o + ml > outLen) fail('lz4: コピーの参照が範囲外です');
    for (let i = 0; i < ml; i++) out[o + i] = out[o - off + i]!;
    o += ml;
  }
  if (o !== outLen) fail('lz4: 展開後の長さが宣言と一致しません');
  return out;
};
const decompress = (codec: number, data: Uint8Array, uncompressed: number): Uint8Array => {
  if (uncompressed > MAX_BYTES) fail(`ページの展開後のサイズが上限を超えます（${uncompressed}）`);
  switch (codec) {
    case 0: return data;
    case 1: return snappyDecompress(data, MAX_BYTES);
    case 2: return new Uint8Array(gunzipSync(data, { maxOutputLength: MAX_BYTES }));
    case 4: return new Uint8Array(brotliDecompressSync(data, { maxOutputLength: MAX_BYTES }));
    case 5: { // 古い Hadoop 形式の LZ4（4 バイトの長さの枠つき）は未対応。LZ4_RAW（7）を使う
      return fail('圧縮方式 LZ4（Hadoop 形式）は未対応です（LZ4_RAW は対応）');
    }
    case 6: {
      const z = zlib as unknown as { zstdDecompressSync?: (b: Uint8Array, o?: object) => Buffer };
      if (!z.zstdDecompressSync) return fail('この Node.js は zstd に対応していません（22.15 以上が必要）');
      return new Uint8Array(z.zstdDecompressSync(data, { maxOutputLength: MAX_BYTES }));
    }
    case 7: return lz4BlockDecompress(data, uncompressed);
    default: return fail(`未対応の圧縮方式です: ${codec}`);
  }
};

// ================================================================ RLE / ビットパックのハイブリッドと、各種の符号化
class Cursor {
  pos = 0;
  constructor(readonly b: Uint8Array) {}
  get dv(): DataView {
    return new DataView(this.b.buffer, this.b.byteOffset, this.b.byteLength);
  }
  need(n: number): void {
    if (n < 0 || this.pos + n > this.b.length) fail('ページのデータが途中で終わっています');
  }
  u32(): number {
    this.need(4);
    const v = this.dv.getUint32(this.pos, true);
    this.pos += 4;
    return v;
  }
  varint(): number {
    let r = 0;
    for (let shift = 0; shift < 35; shift += 7) {
      this.need(1);
      const c = this.b[this.pos++]!;
      r += (c & 0x7f) * 2 ** shift;
      if (!(c & 0x80)) return r;
    }
    return fail('varint が長すぎます');
  }
}
/** RLE / ビットパックのハイブリッドで count 個の整数を読む。 */
const readRle = (c: Cursor, bitWidth: number, count: number): Int32Array => {
  const out = new Int32Array(count);
  if (bitWidth === 0) return out;
  if (bitWidth > 32) fail('ビット幅が大きすぎます');
  let n = 0;
  const byteWidth = (bitWidth + 7) >> 3;
  while (n < count) {
    const h = c.varint();
    if (h & 1) {
      const groups = h >> 1;
      const total = groups * 8;
      const bytes = groups * bitWidth;
      c.need(bytes);
      let bitPos = 0;
      for (let i = 0; i < total && n < count; i++) {
        let v = 0;
        for (let b = 0; b < bitWidth; b++) {
          const idx = bitPos + b;
          v |= ((c.b[c.pos + (idx >> 3)]! >> (idx & 7)) & 1) << b;
        }
        bitPos += bitWidth;
        out[n++] = v;
      }
      c.pos += bytes;
    } else {
      const run = h >> 1;
      c.need(byteWidth);
      let v = 0;
      for (let i = 0; i < byteWidth; i++) v |= c.b[c.pos + i]! << (8 * i);
      c.pos += byteWidth;
      if (run === 0) fail('長さ 0 の RLE の連なりがあります');
      const m = Math.min(run, count - n);
      out.fill(v, n, n + m);
      n += m;
    }
  }
  return out;
};
const bitWidthOf = (maxLevel: number): number => (maxLevel === 0 ? 0 : 32 - Math.clz32(maxLevel));

type Raw = number | bigint | boolean | Uint8Array;
/** DELTA_BINARY_PACKED（32 / 64 ビットの整数）。 */
const readDeltaBinary = (c: Cursor, count: number, is64: boolean): (number | bigint)[] => {
  const blockSize = c.varint();
  const miniBlocks = c.varint();
  const total = c.varint();
  const zig = (): bigint => {
    let r = 0n;
    let shift = 0n;
    for (let i = 0; i < 10; i++) {
      c.need(1);
      const b = c.b[c.pos++]!;
      r |= BigInt(b & 0x7f) << shift;
      if (!(b & 0x80)) return (r >> 1n) ^ -(r & 1n);
      shift += 7n;
    }
    return fail('varint が長すぎます');
  };
  const first = zig();
  if (miniBlocks === 0 || blockSize % miniBlocks !== 0 || (blockSize / miniBlocks) % 8 !== 0) fail('DELTA_BINARY_PACKED のブロックの形式が正しくありません');
  const per = blockSize / miniBlocks;
  const wrap = (v: bigint) => (is64 ? BigInt.asIntN(64, v) : BigInt.asIntN(32, v));
  const out: bigint[] = [wrap(first)];
  let cur = first;
  const want = Math.min(total, count);
  while (out.length < want) {
    const minDelta = zig();
    c.need(miniBlocks);
    const widths = Array.from(c.b.subarray(c.pos, c.pos + miniBlocks));
    c.pos += miniBlocks;
    for (let mb = 0; mb < miniBlocks && out.length < want; mb++) {
      const w = widths[mb]!;
      const bytes = (per * w) >> 3;
      c.need(bytes);
      let bitPos = 0;
      for (let i = 0; i < per && out.length < want; i++) {
        let v = 0n;
        for (let b = 0; b < w; b++) {
          const idx = bitPos + b;
          if ((c.b[c.pos + (idx >> 3)]! >> (idx & 7)) & 1) v |= 1n << BigInt(b);
        }
        bitPos += w;
        cur = wrap(cur + minDelta + v);
        out.push(cur);
      }
      c.pos += bytes;
    }
  }
  return out.map((v) => (is64 ? v : Number(v)));
};
const textDecoder = new TextDecoder('utf-8', { fatal: false });

interface ColumnInfo {
  name: string;
  path: string[];
  type: number; // 0 BOOLEAN 1 INT32 2 INT64 3 INT96 4 FLOAT 5 DOUBLE 6 BYTE_ARRAY 7 FIXED_LEN_BYTE_ARRAY
  typeLength: number;
  optional: boolean;
  converted: number | null;
  logical: TStruct | null;
  scale: number;
  precision: number;
}
const TYPE_NAME = ['BOOLEAN', 'INT32', 'INT64', 'INT96', 'FLOAT', 'DOUBLE', 'BYTE_ARRAY', 'FIXED_LEN_BYTE_ARRAY'];

const readPlain = (c: Cursor, type: number, typeLength: number, count: number): Raw[] => {
  const out: Raw[] = [];
  const dv = c.dv;
  switch (type) {
    case 0: {
      c.need(Math.ceil(count / 8));
      for (let i = 0; i < count; i++) out.push(((c.b[c.pos + (i >> 3)]! >> (i & 7)) & 1) === 1);
      c.pos += Math.ceil(count / 8);
      break;
    }
    case 1: c.need(count * 4); for (let i = 0; i < count; i++) out.push(dv.getInt32(c.pos + i * 4, true)); c.pos += count * 4; break;
    case 2: c.need(count * 8); for (let i = 0; i < count; i++) { const v = dv.getBigInt64(c.pos + i * 8, true); out.push(v >= BigInt(Number.MIN_SAFE_INTEGER) && v <= BigInt(Number.MAX_SAFE_INTEGER) ? Number(v) : v); } c.pos += count * 8; break;
    case 3: c.need(count * 12); for (let i = 0; i < count; i++) out.push(c.b.slice(c.pos + i * 12, c.pos + i * 12 + 12)); c.pos += count * 12; break;
    case 4: c.need(count * 4); for (let i = 0; i < count; i++) out.push(dv.getFloat32(c.pos + i * 4, true)); c.pos += count * 4; break;
    case 5: c.need(count * 8); for (let i = 0; i < count; i++) out.push(dv.getFloat64(c.pos + i * 8, true)); c.pos += count * 8; break;
    case 6:
      for (let i = 0; i < count; i++) {
        const n = c.u32();
        c.need(n);
        out.push(c.b.slice(c.pos, c.pos + n));
        c.pos += n;
      }
      break;
    case 7:
      if (typeLength <= 0) fail('FIXED_LEN_BYTE_ARRAY の長さが不明です');
      c.need(count * typeLength);
      for (let i = 0; i < count; i++) out.push(c.b.slice(c.pos + i * typeLength, c.pos + (i + 1) * typeLength));
      c.pos += count * typeLength;
      break;
    default: fail(`未対応の型です: ${type}`);
  }
  return out;
};
const readValues = (c: Cursor, enc: number, col: ColumnInfo, count: number, dict: Raw[] | null): Raw[] => {
  switch (enc) {
    case 0: return readPlain(c, col.type, col.typeLength, count);
    case 2: case 8: {
      if (!dict) fail('辞書ページがありません');
      c.need(1);
      const w = c.b[c.pos++]!;
      const idx = readRle(c, w, count);
      return Array.from(idx, (i) => (i < dict!.length ? dict![i]! : (fail('辞書の添字が範囲外です') as never)));
    }
    case 3: {
      if (col.type !== 0) fail('RLE は BOOLEAN にだけ使えます');
      c.u32(); // 長さ
      return Array.from(readRle(c, 1, count), (v) => v === 1);
    }
    case 5: {
      if (col.type !== 1 && col.type !== 2) fail('DELTA_BINARY_PACKED は整数にだけ使えます');
      return readDeltaBinary(c, count, col.type === 2).map((v) => (typeof v === 'bigint' && v >= BigInt(Number.MIN_SAFE_INTEGER) && v <= BigInt(Number.MAX_SAFE_INTEGER) ? Number(v) : v));
    }
    case 6: {
      const lens = readDeltaBinary(c, count, false) as number[];
      const out: Raw[] = [];
      for (const n of lens) {
        if (n < 0) fail('長さが負です');
        c.need(n);
        out.push(c.b.slice(c.pos, c.pos + n));
        c.pos += n;
      }
      return out;
    }
    case 7: {
      const prefix = readDeltaBinary(c, count, false) as number[];
      const sfx = readDeltaBinary(c, count, false) as number[];
      const out: Raw[] = [];
      let prev = new Uint8Array(0);
      for (let i = 0; i < count; i++) {
        const pl = prefix[i]!;
        const sl = sfx[i]!;
        if (pl < 0 || sl < 0 || pl > prev.length) fail('DELTA_BYTE_ARRAY の長さが正しくありません');
        c.need(sl);
        const cur = new Uint8Array(pl + sl);
        cur.set(prev.subarray(0, pl), 0);
        cur.set(c.b.subarray(c.pos, c.pos + sl), pl);
        c.pos += sl;
        out.push(cur);
        prev = cur;
      }
      return out;
    }
    case 9: {
      const w = col.type === 4 ? 4 : col.type === 5 ? 8 : col.type === 1 ? 4 : col.type === 2 ? 8 : col.typeLength;
      if (w <= 0) fail('BYTE_STREAM_SPLIT の幅が不明です');
      c.need(count * w);
      const out: Raw[] = [];
      const buf = new Uint8Array(w);
      for (let i = 0; i < count; i++) {
        for (let b = 0; b < w; b++) buf[b] = c.b[c.pos + b * count + i]!;
        const dv = new DataView(buf.buffer);
        out.push(col.type === 4 ? dv.getFloat32(0, true) : col.type === 5 ? dv.getFloat64(0, true) : col.type === 1 ? dv.getInt32(0, true) : col.type === 2 ? Number(dv.getBigInt64(0, true)) : buf.slice());
      }
      c.pos += count * w;
      return out;
    }
    default: return fail(`未対応の符号化です: ${enc}`);
  }
};

// ================================================================ 論理型への変換
export interface ParquetReadOptions {
  /** 読む列（省略すると、読める列すべて）。入れ子・繰り返しの列は、選ばない限り無視される。 */
  columns?: string[];
  /** 'date'（既定）: タイムスタンプを Date に。'raw': 数値（単位はそのまま）。 */
  timestamps?: 'date' | 'raw';
  /** 読む行数の上限。 */
  maxRows?: number;
}
const pad = (n: number, w: number) => String(n).padStart(w, '0');
const decimalString = (bytes: Uint8Array | number | bigint, scale: number): string => {
  let v: bigint;
  if (typeof bytes === 'number') v = BigInt(bytes);
  else if (typeof bytes === 'bigint') v = bytes;
  else {
    v = 0n;
    for (const b of bytes) v = (v << 8n) | BigInt(b);
    if (bytes.length && bytes[0]! & 0x80) v -= 1n << BigInt(8 * bytes.length);
  }
  const neg = v < 0n;
  let s = (neg ? -v : v).toString();
  if (scale > 0) {
    s = s.padStart(scale + 1, '0');
    s = `${s.slice(0, -scale)}.${s.slice(-scale)}`;
  }
  return (neg ? '-' : '') + s;
};
const convert = (raw: Raw, col: ColumnInfo, ts: 'date' | 'raw'): unknown => {
  const lt = col.logical;
  const ct = col.converted;
  const isString = ct === 0 || ct === 4 || ct === 19 || (lt && (lt[1] !== undefined || lt[4] !== undefined || lt[12] !== undefined));
  if (raw instanceof Uint8Array) {
    if (col.type === 3) {
      // INT96: 古い Impala / Spark のタイムスタンプ（ナノ秒 8 バイト + ユリウス日 4 バイト）
      const dv = new DataView(raw.buffer, raw.byteOffset, 12);
      const nanos = dv.getBigInt64(0, true);
      const day = dv.getInt32(8, true);
      const ms = (day - 2440588) * 86400000 + Number(nanos / 1_000_000n);
      return ts === 'date' ? new Date(ms) : ms;
    }
    if (ct === 5 || (lt && lt[5] !== undefined)) return decimalString(raw, col.scale);
    if (lt && lt[14] !== undefined && raw.length === 16) {
      const h = Array.from(raw, (b) => b.toString(16).padStart(2, '0')).join('');
      return `${h.slice(0, 8)}-${h.slice(8, 12)}-${h.slice(12, 16)}-${h.slice(16, 20)}-${h.slice(20)}`;
    }
    return isString ? textDecoder.decode(raw) : raw;
  }
  if (typeof raw === 'number' || typeof raw === 'bigint') {
    if (ct === 5 || (lt && lt[5] !== undefined)) return decimalString(raw, col.scale);
    if (ct === 6 || (lt && lt[6] !== undefined)) {
      const d = new Date(Number(raw) * 86400000);
      return `${pad(d.getUTCFullYear(), 4)}-${pad(d.getUTCMonth() + 1, 2)}-${pad(d.getUTCDate(), 2)}`;
    }
    let unit: 'ms' | 'us' | 'ns' | null = ct === 9 ? 'ms' : ct === 10 ? 'us' : null;
    const tl = lt && lt[8] ? ((lt[8] as TStruct)[2] as TStruct) : null;
    if (tl) unit = tl[1] !== undefined ? 'ms' : tl[2] !== undefined ? 'us' : tl[3] !== undefined ? 'ns' : null;
    if (unit && ts === 'date') {
      const n = typeof raw === 'bigint' ? raw : BigInt(raw);
      const div = unit === 'ms' ? 1n : unit === 'us' ? 1000n : 1_000_000n;
      let q = n / div;
      if (n < 0n && n % div !== 0n) q -= 1n; // 床（負の時刻でも、1 ms 未満を切り捨てて過去側へ）
      return new Date(Number(q));
    }
    // 符号なし整数（UINT_32 = 13・UINT_64 = 14 または INTEGER(isSigned: false)）
    const il = lt && lt[10] ? (lt[10] as TStruct) : null;
    const unsigned64 = ct === 14 || (il !== null && il[2] === false && Number(il[1]) === 64);
    const unsigned32 = ct === 13 || (il !== null && il[2] === false && Number(il[1]) === 32);
    if (unsigned32 && typeof raw === 'number') return raw < 0 ? raw + 2 ** 32 : raw;
    if (unsigned64) {
      const u = BigInt.asUintN(64, BigInt(raw));
      return u <= BigInt(Number.MAX_SAFE_INTEGER) ? Number(u) : u;
    }
  }
  return raw;
};

// ================================================================ メタデータ
export interface ParquetColumn {
  name: string;
  physicalType: string;
  logicalType: string | null;
  optional: boolean;
  /** このライブラリで読める（フラットな列）か。 */
  readable: boolean;
}
export interface ParquetMetadata {
  numRows: number;
  createdBy: string | null;
  columns: ParquetColumn[];
  rowGroups: { numRows: number; bytes: number }[];
}
interface Chunk {
  col: ColumnInfo;
  meta: TStruct;
  codec: number;
  numValues: number;
  start: number;
  size: number;
}
interface Footer {
  numRows: number;
  createdBy: string | null;
  columns: ColumnInfo[];
  unreadable: string[];
  groups: { numRows: number; chunks: Chunk[]; bytes: number }[];
}
const str = (v: TValue | undefined): string => (v instanceof Uint8Array ? textDecoder.decode(v) : '');
const parseFooter = (footer: Uint8Array, fileSize: number): Footer => {
  const m = new Thrift(footer).struct();
  const schema = (m[2] as TStruct[]) ?? fail('スキーマがありません');
  const root = schema[0]!;
  const columns: ColumnInfo[] = [];
  const unreadable: string[] = [];
  const rootChildren = Number(root[5] ?? 0);
  const skipSubtree = (idx: number): number => {
    let remaining = 1;
    let j = idx;
    while (remaining > 0) {
      if (j >= schema.length) fail('スキーマの構造が正しくありません');
      remaining += Number(schema[j]![5] ?? 0) - 1;
      j++;
    }
    return j;
  };
  let i = 1;
  for (let k = 0; k < rootChildren; k++) {
    const e = schema[i] ?? fail('スキーマの構造が正しくありません');
    const nChildren = Number(e[5] ?? 0);
    const name = str(e[4]);
    const rep = Number(e[3] ?? 0);
    if (nChildren > 0 || rep === 2) {
      unreadable.push(name); // 入れ子の構造・繰り返し（リスト・マップなど）は未対応
      i = skipSubtree(i);
      continue;
    }
    columns.push({ name, path: [name], type: Number(e[1]), typeLength: Number(e[2] ?? 0), optional: rep === 1, converted: e[6] === undefined ? null : Number(e[6]), logical: (e[10] as TStruct) ?? null, scale: Number(e[7] ?? 0), precision: Number(e[8] ?? 0) });
    i++;
  }
  const byName = new Map(columns.map((c) => [c.name, c]));
  const groups: Footer['groups'] = [];
  for (const rg of (m[4] as TStruct[]) ?? []) {
    const chunks: Chunk[] = [];
    for (const cc of (rg[1] as TStruct[]) ?? []) {
      const meta = (cc[3] as TStruct) ?? fail('列のメタデータがありません');
      const path = ((meta[3] as Uint8Array[]) ?? []).map((p) => textDecoder.decode(p));
      const col = path.length === 1 ? byName.get(path[0]!) : undefined;
      if (!col) continue;
      const dictOff = meta[11] === undefined ? 0 : Number(meta[11]);
      const dataOff = meta[9] === undefined ? 0 : Number(meta[9]);
      // 辞書ページがあれば、そこが列の先頭。行が 0 件の列は、データページの位置が 0 になることがある
      const offsets = [dictOff, dataOff].filter((x) => x > 0);
      const start = offsets.length ? Math.min(...offsets) : 4;
      const size = Number(meta[7]);
      if (!(start >= 4 && size >= 0 && start + size <= fileSize)) fail('列のデータの位置が、ファイルの範囲外です');
      chunks.push({ col, meta, codec: Number(meta[4] ?? 0), numValues: Number(meta[5]), start, size });
    }
    groups.push({ numRows: Number(rg[3] ?? 0), chunks, bytes: Number(rg[2] ?? 0) });
  }
  return { numRows: Number(m[3] ?? 0), createdBy: m[6] === undefined ? null : str(m[6]), columns, unreadable, groups };
};
const logicalName = (c: ColumnInfo): string | null => {
  const names: Record<number, string> = { 1: 'STRING', 4: 'ENUM', 5: 'DECIMAL', 6: 'DATE', 7: 'TIME', 8: 'TIMESTAMP', 10: 'INTEGER', 12: 'JSON', 13: 'BSON', 14: 'UUID' };
  if (c.logical) for (const k of Object.keys(c.logical)) if (names[Number(k)]) return names[Number(k)]!;
  const conv = ['UTF8', 'MAP', 'MAP_KEY_VALUE', 'LIST', 'ENUM', 'DECIMAL', 'DATE', 'TIME_MILLIS', 'TIME_MICROS', 'TIMESTAMP_MILLIS', 'TIMESTAMP_MICROS', 'UINT_8', 'UINT_16', 'UINT_32', 'UINT_64', 'INT_8', 'INT_16', 'INT_32', 'INT_64', 'JSON', 'BSON', 'INTERVAL'];
  return c.converted !== null ? conv[c.converted] ?? null : null;
};
const checkMagic = (head: Uint8Array, tail: Uint8Array): number => {
  const m = (b: Uint8Array) => String.fromCharCode(...b);
  if (m(head) === 'PARE' || m(tail.subarray(4)) === 'PARE') fail('暗号化された Parquet ファイルは未対応です');
  if (m(head) !== 'PAR1' || m(tail.subarray(4)) !== 'PAR1') fail('Parquet ファイルではありません（マジックナンバーが違います）');
  const len = new DataView(tail.buffer, tail.byteOffset, 8).getUint32(0, true);
  return len;
};
/** バイト列から、フッター（スキーマ・行数・行グループ）だけを読む。 */
export const parquetMetadata = (file: Uint8Array): ParquetMetadata => {
  if (file.length < 12) fail('Parquet ファイルではありません（小さすぎます）');
  const len = checkMagic(file.subarray(0, 4), file.subarray(file.length - 8));
  if (len + 8 > file.length - 4) fail('フッターの長さが正しくありません');
  const f = guard(() => parseFooter(file.subarray(file.length - 8 - len, file.length - 8), file.length));
  return metadataOf(f);
};
const metadataOf = (f: Footer): ParquetMetadata => ({
  numRows: f.numRows,
  createdBy: f.createdBy,
  columns: [...f.columns.map((c) => ({ name: c.name, physicalType: TYPE_NAME[c.type] ?? String(c.type), logicalType: logicalName(c), optional: c.optional, readable: true })), ...f.unreadable.map((n) => ({ name: n, physicalType: 'GROUP', logicalType: null, optional: true, readable: false }))],
  rowGroups: f.groups.map((g) => ({ numRows: g.numRows, bytes: g.bytes })),
});

// ================================================================ 列チャンクの読み取り
const readChunk = (data: Uint8Array, ch: Chunk, expectRows: number): Raw[] => {
  const col = ch.col;
  const out: (Raw | null)[] = [];
  let dict: Raw[] | null = null;
  const c0 = new Cursor(data);
  const maxDef = col.optional ? 1 : 0;
  while (out.length < ch.numValues && c0.pos < data.length) {
    const th = new Thrift(data, c0.pos);
    const ph = th.struct();
    c0.pos = th.pos;
    const ptype = Number(ph[1]);
    const uncompressed = Number(ph[2]);
    const compressed = Number(ph[3]);
    if (!(compressed >= 0 && uncompressed >= 0) || c0.pos + compressed > data.length) fail('ページの大きさが範囲外です');
    const body = data.subarray(c0.pos, c0.pos + compressed);
    c0.pos += compressed;
    if (ptype === 2) {
      const dh = (ph[7] as TStruct) ?? fail('辞書ページのヘッダーがありません');
      const page = decompress(ch.codec, body, uncompressed);
      dict = readPlain(new Cursor(page), col.type, col.typeLength, Number(dh[1]));
    } else if (ptype === 0) {
      const dh = (ph[5] as TStruct) ?? fail('データページのヘッダーがありません');
      const n = Number(dh[1]);
      if (n > expectRows + 1 && n > ch.numValues) fail('ページの値の数が大きすぎます');
      const page = new Cursor(decompress(ch.codec, body, uncompressed));
      let defs: Int32Array | null = null;
      if (maxDef > 0) {
        const len = page.u32();
        page.need(len);
        defs = readRle(new Cursor(page.b.subarray(page.pos, page.pos + len)), bitWidthOf(maxDef), n);
        page.pos += len;
      }
      const present = defs ? defs.reduce((a, d) => a + (d === maxDef ? 1 : 0), 0) : n;
      const vals = readValues(page, Number(dh[2]), col, present, dict);
      let vi = 0;
      for (let i = 0; i < n; i++) out.push(defs && defs[i] !== maxDef ? null : vals[vi++]!);
    } else if (ptype === 3) {
      const dh = (ph[8] as TStruct) ?? fail('データページ v2 のヘッダーがありません');
      const n = Number(dh[1]);
      const defLen = Number(dh[5] ?? 0);
      const repLen = Number(dh[6] ?? 0);
      if (repLen > 0) fail('繰り返しのある列は未対応です');
      if (defLen + repLen > body.length) fail('レベルの長さが範囲外です');
      let defs: Int32Array | null = null;
      if (maxDef > 0) defs = readRle(new Cursor(body.subarray(repLen, repLen + defLen)), bitWidthOf(maxDef), n);
      const rest = body.subarray(repLen + defLen);
      const isCompressed = dh[7] === undefined ? true : dh[7] === true;
      const values = isCompressed && ch.codec !== 0 ? decompress(ch.codec, rest, uncompressed - repLen - defLen) : rest;
      const present = defs ? defs.reduce((a, d) => a + (d === maxDef ? 1 : 0), 0) : n;
      const vals = readValues(new Cursor(values), Number(dh[4]), col, present, dict);
      let vi = 0;
      for (let i = 0; i < n; i++) out.push(defs && defs[i] !== maxDef ? null : vals[vi++]!);
    } else if (ptype === 1) continue; // インデックスページは飛ばす
    else fail(`未対応のページの種類です: ${ptype}`);
  }
  if (out.length !== expectRows) fail(`列 ${col.name} の値の数（${out.length}）が行数（${expectRows}）と一致しません`);
  return out as Raw[];
};
const selectColumns = (f: Footer, want?: string[]): ColumnInfo[] => {
  if (!want) return f.columns;
  const have = new Map(f.columns.map((c) => [c.name, c]));
  return want.map((n) => have.get(n) ?? fail(f.unreadable.includes(n) ? `列 ${n} は入れ子・繰り返しの構造で、未対応です` : `列がありません: ${n}`));
};
function* rowsOfGroup(f: Footer, gi: number, getRange: (start: number, size: number) => Uint8Array, cols: ColumnInfo[], o: ParquetReadOptions): Generator<Record<string, unknown>> {
  const g = f.groups[gi]!;
  const data = new Map<string, unknown[]>();
  for (const col of cols) {
    const ch = g.chunks.find((c) => c.col === col);
    if (!ch) fail(`行グループ ${gi} に列 ${col.name} がありません`);
    data.set(col.name, guard(() => readChunk(getRange(ch!.start, ch!.size), ch!, g.numRows)).map((v) => (v === null ? null : convert(v as Raw, col, o.timestamps ?? 'date'))));
  }
  for (let r = 0; r < g.numRows; r++) {
    const row: Record<string, unknown> = {};
    for (const col of cols) Object.defineProperty(row, col.name, { value: data.get(col.name)![r], enumerable: true, writable: true, configurable: true });
    yield row;
  }
}
/** バイト列の Parquet を、行（オブジェクト）として 1 行ずつ返す（行グループ単位で読むので、列のデータを一度に全部は展開しない）。 */
export function* parquetRows(file: Uint8Array, options: ParquetReadOptions = {}): Generator<Record<string, unknown>> {
  if (file.length < 12) fail('Parquet ファイルではありません（小さすぎます）');
  const len = checkMagic(file.subarray(0, 4), file.subarray(file.length - 8));
  if (len + 8 > file.length - 4) fail('フッターの長さが正しくありません');
  const f = guard(() => parseFooter(file.subarray(file.length - 8 - len, file.length - 8), file.length));
  const cols = selectColumns(f, options.columns);
  let n = 0;
  for (let gi = 0; gi < f.groups.length; gi++) {
    for (const row of rowsOfGroup(f, gi, (s, z) => file.subarray(s, s + z), cols, options)) {
      if (options.maxRows !== undefined && n >= options.maxRows) return;
      n++;
      yield row;
    }
  }
}
/** 全部の行を配列にして返す。 */
export const readParquet = (file: Uint8Array, options: ParquetReadOptions = {}): { metadata: ParquetMetadata; rows: Record<string, unknown>[] } => ({ metadata: parquetMetadata(file), rows: [...parquetRows(file, options)] });
/** ファイルから、フッターと必要な列のデータだけを読む（ファイル全体をメモリに載せない）。行グループごとに 1 行ずつ返す。 */
export async function* parquetFileRows(path: string, options: ParquetReadOptions = {}): AsyncGenerator<Record<string, unknown>> {
  const fh = await open(path, 'r');
  try {
    const size = (await fh.stat()).size;
    if (size < 12) fail('Parquet ファイルではありません（小さすぎます）');
    const readAt = async (pos: number, n: number): Promise<Uint8Array> => {
      const buf = Buffer.alloc(n);
      const { bytesRead } = await fh.read(buf, 0, n, pos);
      if (bytesRead !== n) fail('ファイルの読み込みが途中で終わりました');
      return buf;
    };
    const head = await readAt(0, 4);
    const tail = await readAt(size - 8, 8);
    const len = checkMagic(head, tail);
    if (len + 12 > size) fail('フッターの長さが正しくありません');
    const footerBytes = await readAt(size - 8 - len, len);
    const f = guard(() => parseFooter(footerBytes, size));
    const cols = selectColumns(f, options.columns);
    let n = 0;
    for (let gi = 0; gi < f.groups.length; gi++) {
      const g = f.groups[gi]!;
      const loaded = new Map<number, Uint8Array>();
      for (const col of cols) {
        const ch = g.chunks.find((c) => c.col === col);
        if (ch) loaded.set(ch.start, await readAt(ch.start, ch.size));
      }
      for (const row of rowsOfGroup(f, gi, (s) => loaded.get(s)!, cols, options)) {
        if (options.maxRows !== undefined && n >= options.maxRows) return;
        n++;
        yield row;
      }
    }
  } finally {
    await fh.close();
  }
}
/** ファイルのフッターだけを読む。 */
export const parquetFileMetadata = async (path: string): Promise<ParquetMetadata> => {
  const fh = await open(path, 'r');
  try {
    const size = (await fh.stat()).size;
    if (size < 12) fail('Parquet ファイルではありません（小さすぎます）');
    const tail = Buffer.alloc(8);
    await fh.read(tail, 0, 8, size - 8);
    const head = Buffer.alloc(4);
    await fh.read(head, 0, 4, 0);
    const len = checkMagic(head, tail);
    if (len + 12 > size) fail('フッターの長さが正しくありません');
    const foot = Buffer.alloc(len);
    await fh.read(foot, 0, len, size - 8 - len);
    return metadataOf(guard(() => parseFooter(foot, size)));
  } finally {
    await fh.close();
  }
};
