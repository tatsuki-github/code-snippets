/**
 * ZIP の作成・読み取り・安全な展開（外部ライブラリなし。node:zlib だけを使う）。
 * - 作成: deflate / 無圧縮、日本語のファイル名（UTF-8 フラグ）、更新日時（UTC の拡張タイムスタンプ + DOS 時刻）、フォルダ、UNIX の権限。macOS / Windows / Linux の標準ツールで開ける。
 * - 読み取り: 中央ディレクトリを読み、CRC とサイズを確かめてから返す。UTF-8 フラグのない古い ZIP のファイル名は Shift_JIS として読む（Windows 日本語版で作られたもの）。
 * - 展開（extractZip）: Zip Slip（../ や絶対パスで外へ書く）・圧縮爆弾（展開後のサイズ・倍率の上限）・シンボリックリンク・上書き・特殊な権限ビットを防ぐ。
 * 非対応: ZIP64（4GB 以上・65535 件以上）、暗号化（検出して拒否）、複数ファイルに分割された ZIP、deflate 以外の圧縮方式。メモリ上で処理するので、数百 MB までの用途向け。
 */
import { chmod, lstat, mkdir, realpath, utimes, writeFile } from 'node:fs/promises';
import { dirname, join, resolve, sep } from 'node:path';
import { deflateRawSync, inflateRawSync } from 'node:zlib';

export class ZipError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'ZipError';
  }
}

const CRC_TABLE = (() => {
  const t = new Uint32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    t[n] = c >>> 0;
  }
  return t;
})();
export function crc32(data: Uint8Array, start = 0): number {
  let c = ~start >>> 0;
  for (let i = 0; i < data.length; i++) c = CRC_TABLE[(c ^ data[i]!) & 255]! ^ (c >>> 8);
  return ~c >>> 0;
}

// ---- 作成
export type ZipInput = {
  /** '/' 区切りの相対パス。末尾が '/' ならフォルダ。 */
  name: string;
  data?: Uint8Array | string;
  /** 既定は 1980-01-01（再現できるように、現在時刻は使わない）。 */
  mtime?: Date;
  /** 圧縮しない（すでに圧縮済みの画像・動画など）。 */
  store?: boolean;
  /** UNIX の権限（既定: ファイル 0o644・フォルダ 0o755）。 */
  mode?: number;
};
export type ZipWriteOptions = { comment?: string; /** deflate の圧縮レベル 1〜9（既定 6）。 */ level?: number };
const MAX32 = 0xffffffff;
const enc = new TextEncoder();
const DEFAULT_TIME = new Date(Date.UTC(1980, 0, 1));
function dosTime(d: Date) {
  const t = d.getTime() < DEFAULT_TIME.getTime() ? DEFAULT_TIME : d;
  const year = Math.min(Math.max(t.getUTCFullYear(), 1980), 2107);
  return { time: ((t.getUTCHours() << 11) | (t.getUTCMinutes() << 5) | (t.getUTCSeconds() >> 1)) & 0xffff, date: (((year - 1980) << 9) | ((t.getUTCMonth() + 1) << 5) | t.getUTCDate()) & 0xffff };
}
/** 作成時のファイル名の検査（外へ出る・絶対・バックスラッシュ・制御文字は拒否）。 */
export function checkEntryName(name: string): string {
  const n = name.normalize('NFC');
  if (!n || n.length > 1024 || /[\0\\]/.test(n) || n.startsWith('/') || /^[A-Za-z]:/.test(n) || /[\u0001-\u001f\u007f]/.test(n)) throw new ZipError(`ファイル名が不正です: ${JSON.stringify(name)}`);
  const parts = n.split('/').filter((p, i, a) => p !== '' || i === a.length - 1);
  if (parts.some((p) => p === '..' || p === '.')) throw new ZipError(`ファイル名に . や .. は使えません: ${name}`);
  return n;
}
/** ZIP を作る。同じ入力なら同じバイト列になる。 */
export function createZip(entries: readonly ZipInput[], options: ZipWriteOptions = {}): Uint8Array {
  if (entries.length > 65535) throw new ZipError('ZIP64 は非対応です（65535 件まで）');
  const seen = new Set<string>();
  const chunks: Uint8Array[] = [];
  const central: Uint8Array[] = [];
  let offset = 0;
  const u16 = (v: number) => Uint8Array.of(v & 255, (v >>> 8) & 255);
  const u32 = (v: number) => Uint8Array.of(v & 255, (v >>> 8) & 255, (v >>> 16) & 255, (v >>> 24) & 255);
  const cat = (...parts: Uint8Array[]) => {
    const out = new Uint8Array(parts.reduce((s, p) => s + p.length, 0));
    let at = 0;
    for (const p of parts) {
      out.set(p, at);
      at += p.length;
    }
    return out;
  };
  for (const e of entries) {
    const name = checkEntryName(e.name);
    const isDir = name.endsWith('/');
    if (seen.has(name.toLowerCase())) throw new ZipError(`同じファイル名が重複しています: ${name}`);
    seen.add(name.toLowerCase());
    const raw = isDir ? new Uint8Array(0) : typeof e.data === 'string' ? enc.encode(e.data) : (e.data ?? new Uint8Array(0));
    if (isDir && e.data && e.data.length) throw new ZipError(`フォルダにデータは持てません: ${name}`);
    if (raw.length >= MAX32) throw new ZipError(`ZIP64 は非対応です（4GB 未満のファイルだけ）: ${name}`);
    const deflated = isDir || e.store || raw.length === 0 ? null : deflateRawSync(raw, { level: options.level ?? 6 });
    const useDeflate = deflated !== null && deflated.length < raw.length;
    const body = useDeflate ? deflated : raw;
    const method = useDeflate ? 8 : 0;
    const crc = crc32(raw);
    const nameBytes = enc.encode(name);
    const mtime = e.mtime ?? DEFAULT_TIME;
    const { time, date } = dosTime(mtime);
    const unix = Math.floor(mtime.getTime() / 1000);
    const extra = cat(u16(0x5455), u16(5), Uint8Array.of(1), u32(unix >>> 0)); // 拡張タイムスタンプ（UTC の更新日時）
    const mode = (e.mode ?? (isDir ? 0o755 : 0o644)) & 0o7777;
    const flags = 0x0800; // ファイル名は UTF-8
    const local = cat(u32(0x04034b50), u16(20), u16(flags), u16(method), u16(time), u16(date), u32(crc), u32(body.length), u32(raw.length), u16(nameBytes.length), u16(extra.length), nameBytes, extra);
    chunks.push(local, body);
    central.push(cat(u32(0x02014b50), u16((3 << 8) | 20), u16(20), u16(flags), u16(method), u16(time), u16(date), u32(crc), u32(body.length), u32(raw.length), u16(nameBytes.length), u16(extra.length), u16(0), u16(0), u16(0), u32(((isDir ? 0o040000 : 0o100000) | mode) * 65536 + (isDir ? 0x10 : 0)), u32(offset), nameBytes, extra));
    offset += local.length + body.length;
    if (offset >= MAX32) throw new ZipError('ZIP64 は非対応です（全体で 4GB 未満）');
  }
  const cd = cat(...central);
  const comment = enc.encode(options.comment ?? '');
  if (comment.length > 65535) throw new ZipError('コメントが長すぎます');
  return cat(...chunks, cd, u32(0x06054b50), u16(0), u16(0), u16(entries.length), u16(entries.length), u32(cd.length), u32(offset), u16(comment.length), comment);
}

// ---- 読み取り
// IBM PC（cp437）の 0x80〜0xFF。TextDecoder が対応していないので表を持つ。
const CP437_HIGH = 'ÇüéâäàåçêëèïîìÄÅÉæÆôöòûùÿÖÜ¢£¥₧ƒáíóúñÑªº¿⌐¬½¼¡«»░▒▓│┤╡╢╖╕╣║╗╝╜╛┐└┴┬├─┼╞╟╚╔╩╦╠═╬╧╨╤╥╙╘╒╓╫╪┘┌█▄▌▐▀αßΓπΣσµτΦΘΩδ∞φε∩≡±≥≤⌠⌡÷≈°∙·√ⁿ²■\u00a0';
const decodeCp437 = (b: Uint8Array) => [...b].map((x) => (x < 0x80 ? String.fromCharCode(x) : CP437_HIGH[x - 0x80]!)).join('');
export type ZipReadLimits = {
  /** 既定 10,000 件。 */
  maxEntries?: number;
  /** 展開後の合計（既定 1GB）。 */
  maxTotalBytes?: number;
  /** 1 ファイルの展開後の大きさ（既定 500MB）。 */
  maxEntryBytes?: number;
  /** 展開後 ÷ 圧縮後の倍率（既定 1000。圧縮爆弾の検出）。 */
  maxRatio?: number;
  /** UTF-8 フラグのない名前の読み方（既定 shift_jis）。まず厳密な UTF-8 として読めるか試し、読めなければこれを使う。 */
  legacyEncoding?: 'shift_jis' | 'cp437' | 'utf-8';
};
export type ZipEntry = {
  name: string;
  isDirectory: boolean;
  isSymlink: boolean;
  encrypted: boolean;
  size: number;
  compressedSize: number;
  method: number;
  crc32: number;
  mtime: Date;
  /** UNIX の権限（UNIX で作られた ZIP のとき）。 */
  mode?: number;
  comment: string;
  /** 中身（CRC とサイズを確かめる）。暗号化・未対応の圧縮方式・壊れたものは ZipError。 */
  data(): Uint8Array;
};
export function readZip(input: Uint8Array, limits: ZipReadLimits = {}): ZipEntry[] {
  const buf = input;
  const dv = new DataView(buf.buffer, buf.byteOffset, buf.byteLength);
  const maxEntries = limits.maxEntries ?? 10_000;
  const maxTotal = limits.maxTotalBytes ?? 1_000_000_000;
  const maxEntry = limits.maxEntryBytes ?? 500_000_000;
  const maxRatio = limits.maxRatio ?? 1000;
  if (buf.length < 22) throw new ZipError('ZIP ではありません（小さすぎます）');
  let eocd = -1;
  for (let i = buf.length - 22; i >= Math.max(0, buf.length - 22 - 65535); i--) {
    if (dv.getUint32(i, true) === 0x06054b50 && i + 22 + dv.getUint16(i + 20, true) <= buf.length) {
      eocd = i;
      break;
    }
  }
  if (eocd === -1) throw new ZipError('ZIP ではありません（終端の記録がありません）');
  const diskNo = dv.getUint16(eocd + 4, true);
  const count = dv.getUint16(eocd + 10, true);
  const cdSize = dv.getUint32(eocd + 12, true);
  const cdOffset = dv.getUint32(eocd + 16, true);
  if (diskNo !== 0 || dv.getUint16(eocd + 6, true) !== 0) throw new ZipError('分割された ZIP は非対応です');
  if (count === 0xffff || cdSize === MAX32 || cdOffset === MAX32) throw new ZipError('ZIP64 は非対応です');
  if (count > maxEntries) throw new ZipError(`ファイル数が上限（${maxEntries}）を超えています: ${count}`);
  if (cdOffset + cdSize > eocd) throw new ZipError('ZIP が壊れています（中央ディレクトリの位置が不正）');
  const out: ZipEntry[] = [];
  let total = 0;
  let p = cdOffset;
  const utf8 = new TextDecoder('utf-8', { fatal: true });
  const legacy = (b: Uint8Array) => (limits.legacyEncoding === 'cp437' ? decodeCp437(b) : new TextDecoder(limits.legacyEncoding ?? 'shift_jis').decode(b));
  for (let n = 0; n < count; n++) {
    if (p + 46 > eocd || dv.getUint32(p, true) !== 0x02014b50) throw new ZipError('ZIP が壊れています（中央ディレクトリ）');
    const versionMadeBy = dv.getUint16(p + 4, true);
    const flags = dv.getUint16(p + 8, true);
    const method = dv.getUint16(p + 10, true);
    const dtime = dv.getUint16(p + 12, true);
    const ddate = dv.getUint16(p + 14, true);
    const crc = dv.getUint32(p + 16, true);
    const csize = dv.getUint32(p + 20, true);
    const usize = dv.getUint32(p + 24, true);
    const nameLen = dv.getUint16(p + 28, true);
    const extraLen = dv.getUint16(p + 30, true);
    const commentLen = dv.getUint16(p + 32, true);
    const external = dv.getUint32(p + 38, true);
    const localOffset = dv.getUint32(p + 42, true);
    if (csize === MAX32 || usize === MAX32 || localOffset === MAX32) throw new ZipError('ZIP64 は非対応です');
    const end = p + 46 + nameLen + extraLen + commentLen;
    if (end > eocd) throw new ZipError('ZIP が壊れています（ファイル名の長さ）');
    const nameBytes = buf.subarray(p + 46, p + 46 + nameLen);
    let name: string;
    if (flags & 0x0800) name = utf8.decode(nameBytes);
    else {
      try {
        name = utf8.decode(nameBytes);
      } catch {
        name = legacy(nameBytes);
      }
    }
    // 拡張タイムスタンプ（UTC）があればそれを使う。なければ DOS 時刻（時差の情報がないので UTC として扱う）
    let mtime = new Date(Date.UTC(1980 + (ddate >> 9), Math.max(0, ((ddate >> 5) & 15) - 1), Math.max(1, ddate & 31), dtime >> 11, (dtime >> 5) & 63, (dtime & 31) * 2));
    for (let x = p + 46 + nameLen, xe = x + extraLen; x + 4 <= xe; ) {
      const id = dv.getUint16(x, true);
      const len = dv.getUint16(x + 2, true);
      if (id === 0x5455 && len >= 5 && (buf[x + 4]! & 1)) mtime = new Date(dv.getUint32(x + 5, true) * 1000);
      x += 4 + len;
    }
    const isUnix = versionMadeBy >> 8 === 3;
    const mode = isUnix ? external >>> 16 : undefined;
    const isDirectory = name.endsWith('/') || (external & 0x10) !== 0 || (mode !== undefined && (mode & 0o170000) === 0o040000);
    const isSymlink = mode !== undefined && (mode & 0o170000) === 0o120000;
    const encrypted = (flags & 1) !== 0;
    total += usize;
    if (usize > maxEntry) throw new ZipError(`1 ファイルの展開後のサイズが上限を超えています: ${name}（${usize} バイト）`);
    if (total > maxTotal) throw new ZipError(`展開後の合計サイズが上限（${maxTotal} バイト）を超えています`);
    if (csize > 0 ? usize / csize > maxRatio : usize > 0) throw new ZipError(`圧縮の倍率が異常です（圧縮爆弾の疑い）: ${name}`);
    const comment = commentLen ? new TextDecoder('utf-8').decode(buf.subarray(p + 46 + nameLen + extraLen, end)) : '';
    out.push({
      name,
      isDirectory,
      isSymlink,
      encrypted,
      size: usize,
      compressedSize: csize,
      method,
      crc32: crc,
      mtime,
      mode,
      comment,
      data() {
        if (encrypted) throw new ZipError(`暗号化されたファイルは非対応です: ${name}`);
        if (isDirectory) return new Uint8Array(0);
        if (method !== 0 && method !== 8) throw new ZipError(`未対応の圧縮方式です（${method}）: ${name}`);
        if (localOffset + 30 > eocd || dv.getUint32(localOffset, true) !== 0x04034b50) throw new ZipError(`ZIP が壊れています（ローカルヘッダー）: ${name}`);
        const start = localOffset + 30 + dv.getUint16(localOffset + 26, true) + dv.getUint16(localOffset + 28, true);
        if (start + csize > cdOffset) throw new ZipError(`ZIP が壊れています（データの範囲）: ${name}`);
        const body = buf.subarray(start, start + csize);
        let data: Uint8Array;
        try {
          data = method === 0 ? body : inflateRawSync(body, { maxOutputLength: usize + 1 });
        } catch (e) {
          throw new ZipError(`展開できません（データが壊れているか、宣言より大きい）: ${name} (${(e as Error).message})`);
        }
        if (data.length !== usize) throw new ZipError(`サイズが一致しません: ${name}`);
        if (crc32(data) !== crc) throw new ZipError(`CRC が一致しません（データが壊れています）: ${name}`);
        return data;
      },
    });
    p = end;
  }
  return out;
}

// ---- 展開
export type ExtractOptions = ZipReadLimits & {
  /** 既存のファイルを上書きする（既定 false。あれば skipped に入れる）。 */
  overwrite?: boolean;
  /** 一部だけ展開する。 */
  filter?: (entry: ZipEntry) => boolean;
};
export type ExtractResult = { files: string[]; dirs: string[]; skipped: { name: string; reason: string }[] };
/** 展開先の中の安全な相対パスにする。外へ出る・絶対・ドライブ文字・NUL・空は null。 */
export function safeExtractPath(name: string): string | null {
  const n = name.normalize('NFC').replace(/\\/g, '/');
  if (!n || n.includes('\0') || n.startsWith('/') || /^[A-Za-z]:/.test(n)) return null;
  const parts = n.split('/').filter((p) => p !== '' && p !== '.');
  if (!parts.length || parts.some((p) => p === '..')) return null;
  return parts.join('/');
}
/**
 * 展開先のフォルダへ安全に展開する。外へ出るパス・シンボリックリンク・暗号化・上書き（overwrite なし）は、書き込まずに skipped に理由を入れる。
 * 展開先に元からあるシンボリックリンクを経由して外へ書くことも拒否する。
 */
export async function extractZip(input: Uint8Array, destDir: string, options: ExtractOptions = {}): Promise<ExtractResult> {
  const entries = readZip(input, options).filter((e) => options.filter?.(e) ?? true);
  const dest = resolve(destDir);
  await mkdir(dest, { recursive: true });
  const realDest = await realpath(dest);
  const result: ExtractResult = { files: [], dirs: [], skipped: [] };
  const seen = new Set<string>();
  const inside = async (abs: string) => {
    let cur = abs;
    for (;;) {
      const r = await realpath(cur).catch(() => null);
      if (r) return r === realDest || r.startsWith(realDest + sep);
      const up = dirname(cur);
      if (up === cur) return false;
      cur = up;
    }
  };
  for (const e of entries) {
    const rel = safeExtractPath(e.name);
    if (!rel) {
      result.skipped.push({ name: e.name, reason: '展開先の外を指す、または不正なパスです' });
      continue;
    }
    if (e.isSymlink) {
      result.skipped.push({ name: e.name, reason: 'シンボリックリンクは展開しません' });
      continue;
    }
    if (e.encrypted) {
      result.skipped.push({ name: e.name, reason: '暗号化されています' });
      continue;
    }
    const key = rel.toLowerCase();
    if (seen.has(key)) throw new ZipError(`同じ名前（大文字小文字を除く）のファイルが複数あります: ${rel}`);
    seen.add(key);
    const abs = join(dest, rel);
    if (!(await inside(abs))) {
      result.skipped.push({ name: e.name, reason: '展開先の外を指しています（シンボリックリンク経由）' });
      continue;
    }
    if (e.isDirectory) {
      await mkdir(abs, { recursive: true });
      result.dirs.push(rel);
      continue;
    }
    if (!options.overwrite && (await lstat(abs).catch(() => null))) {
      result.skipped.push({ name: e.name, reason: 'すでに同じ名前のファイルがあります（上書きしません）' });
      continue;
    }
    const data = e.data(); // CRC・サイズを確かめてから書く
    await mkdir(dirname(abs), { recursive: true });
    if (!(await inside(dirname(abs)))) {
      result.skipped.push({ name: e.name, reason: '展開先の外を指しています（シンボリックリンク経由）' });
      continue;
    }
    await writeFile(abs, data, { flag: options.overwrite ? 'w' : 'wx' });
    await chmod(abs, e.mode !== undefined && (e.mode & 0o111) !== 0 ? 0o755 : 0o644); // setuid などの特殊ビットは引き継がない
    await utimes(abs, e.mtime, e.mtime);
    result.files.push(rel);
  }
  return result;
}
