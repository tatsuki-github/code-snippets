/** 画像のバイト列だけで行う安全対策: 形式・縦横サイズの取得（JPEG/PNG/GIF/WebP）、巨大画像（画素爆弾）の拒否、EXIF の位置情報（GPS）検出、JPEG/PNG のメタデータ除去（向きだけ残すことも可能）。デコードやリサイズは行わない。 */
export type ImageInfo = { format: 'jpeg' | 'png' | 'gif' | 'webp'; width: number; height: number };

const u16 = (b: Uint8Array, o: number) => (b[o]! << 8) | b[o + 1]!;
const u32 = (b: Uint8Array, o: number) => ((b[o]! << 24) >>> 0) + (b[o + 1]! << 16) + (b[o + 2]! << 8) + b[o + 3]!;
const ascii = (b: Uint8Array, o: number, n: number) => String.fromCharCode(...b.slice(o, o + n));

/** 形式とサイズを返す。画像として解釈できない・途中で切れている場合は null。拡張子や Content-Type は信用せず、必ず中身で判定する。 */
export function readImageInfo(b: Uint8Array): ImageInfo | null {
  if (b.length >= 4 && b[0] === 0xff && b[1] === 0xd8) {
    let p = 2;
    while (p + 4 <= b.length) {
      if (b[p] !== 0xff) return null;
      const m = b[p + 1]!;
      if (m === 0xff) { p++; continue; } // 詰め物
      if (m === 0xd8 || m === 0x01 || (m >= 0xd0 && m <= 0xd7)) { p += 2; continue; }
      const len = u16(b, p + 2);
      if (len < 2) return null;
      if (m >= 0xc0 && m <= 0xcf && m !== 0xc4 && m !== 0xc8 && m !== 0xcc) return p + 9 <= b.length ? { format: 'jpeg', height: u16(b, p + 5), width: u16(b, p + 7) } : null;
      if (m === 0xda) return null; // サイズ情報より前に画像データが始まった
      p += 2 + len;
    }
    return null;
  }
  if (b.length >= 24 && ascii(b, 1, 3) === 'PNG' && b[0] === 0x89 && ascii(b, 12, 4) === 'IHDR') return { format: 'png', width: u32(b, 16), height: u32(b, 20) };
  if (b.length >= 10 && (ascii(b, 0, 6) === 'GIF87a' || ascii(b, 0, 6) === 'GIF89a')) return { format: 'gif', width: b[6]! | (b[7]! << 8), height: b[8]! | (b[9]! << 8) };
  if (b.length >= 30 && ascii(b, 0, 4) === 'RIFF' && ascii(b, 8, 4) === 'WEBP') {
    const kind = ascii(b, 12, 4);
    if (kind === 'VP8X') return { format: 'webp', width: 1 + (b[24]! | (b[25]! << 8) | (b[26]! << 16)), height: 1 + (b[27]! | (b[28]! << 8) | (b[29]! << 16)) };
    if (kind === 'VP8L' && b[20] === 0x2f) { const bits = (b[21]! | (b[22]! << 8) | (b[23]! << 16) | (b[24]! << 24)) >>> 0; return { format: 'webp', width: 1 + (bits & 0x3fff), height: 1 + ((bits >>> 14) & 0x3fff) }; }
    if (kind === 'VP8 ' && b[23] === 0x9d && b[24] === 0x01 && b[25] === 0x2a) return { format: 'webp', width: (b[26]! | (b[27]! << 8)) & 0x3fff, height: (b[28]! | (b[29]! << 8)) & 0x3fff };
  }
  return null;
}

/** 受け入れ可否の検査。縦横が 0、または画素数が maxPixels（既定 4000 万 ≒ 6000×6000）超なら拒否（小さなファイルで大量メモリを消費させる攻撃の対策）。理由の配列を返し、空なら OK。 */
export function checkImage(b: Uint8Array, o: { maxBytes?: number; maxPixels?: number; formats?: ImageInfo['format'][] } = {}): string[] {
  const errors: string[] = [];
  if (b.length > (o.maxBytes ?? 10 * 1024 * 1024)) errors.push('file too large');
  const info = readImageInfo(b);
  if (!info) return [...errors, 'not a supported image'];
  if (o.formats && !o.formats.includes(info.format)) errors.push(`format not allowed: ${info.format}`);
  if (info.width < 1 || info.height < 1) errors.push('invalid dimensions');
  if (info.width * info.height > (o.maxPixels ?? 40_000_000)) errors.push('too many pixels');
  return errors;
}

type Exif = { orientation: number | null; hasGps: boolean };
function parseExif(tiff: Uint8Array): Exif {
  const out: Exif = { orientation: null, hasGps: false };
  if (tiff.length < 8) return out;
  const le = ascii(tiff, 0, 2) === 'II';
  if (!le && ascii(tiff, 0, 2) !== 'MM') return out;
  const r16 = (o: number) => (o + 2 <= tiff.length ? (le ? tiff[o]! | (tiff[o + 1]! << 8) : (tiff[o]! << 8) | tiff[o + 1]!) : 0);
  const r32 = (o: number) => (o + 4 <= tiff.length ? (le ? (tiff[o]! | (tiff[o + 1]! << 8) | (tiff[o + 2]! << 16) | (tiff[o + 3]! << 24)) >>> 0 : ((tiff[o]! << 24) | (tiff[o + 1]! << 16) | (tiff[o + 2]! << 8) | tiff[o + 3]!) >>> 0) : 0);
  const ifd = r32(4);
  if (ifd < 8 || ifd + 2 > tiff.length) return out;
  const n = Math.min(r16(ifd), 256);
  for (let i = 0; i < n; i++) {
    const e = ifd + 2 + i * 12;
    const tag = r16(e);
    if (tag === 0x0112) out.orientation = r16(e + 8);
    if (tag === 0x8825) out.hasGps = true;
  }
  return out;
}
function jpegSegments(b: Uint8Array) {
  const segs: { marker: number; start: number; end: number }[] = [];
  let p = 2;
  while (p + 4 <= b.length && b[p] === 0xff) {
    const m = b[p + 1]!;
    if (m === 0xff) { p++; continue; }
    if (m === 0xd8 || m === 0x01 || (m >= 0xd0 && m <= 0xd7)) { p += 2; continue; }
    if (m === 0xda) { segs.push({ marker: m, start: p, end: b.length }); break; } // 以降は画像データ
    const len = u16(b, p + 2);
    if (len < 2 || p + 2 + len > b.length) throw new RangeError('truncated JPEG');
    segs.push({ marker: m, start: p, end: p + 2 + len });
    p += 2 + len;
  }
  return segs;
}
const isExifSeg = (b: Uint8Array, s: { marker: number; start: number }) => s.marker === 0xe1 && ascii(b, s.start + 4, 6) === 'Exif\0\0';

/** JPEG に位置情報（GPS）が入っているか、撮影時の向き(1〜8)は何か。EXIF が無ければ hasGps=false / orientation=null。 */
export function readJpegExif(b: Uint8Array): Exif {
  if (!(b[0] === 0xff && b[1] === 0xd8)) throw new RangeError('not a JPEG');
  const seg = jpegSegments(b).find((s) => isExifSeg(b, s));
  return seg ? parseExif(b.slice(seg.start + 10, seg.end)) : { orientation: null, hasGps: false };
}

const PNG_DROP = new Set(['tEXt', 'zTXt', 'iTXt', 'eXIf', 'tIME']);
/**
 * 公開前のメタデータ除去（JPEG: EXIF・XMP・Photoshop・コメント / PNG: テキスト・EXIF・更新日時）。色の情報（ICC）と画像データは変更しない。
 * JPEG の向きは既定で残す（向きだけを含む最小の EXIF を作り直す）。消すとスマホの縦向き写真が横倒しで表示されるため。向きも消すなら keepOrientation: false。
 */
export function stripImageMetadata(b: Uint8Array, o: { keepOrientation?: boolean } = {}): Uint8Array {
  const info = readImageInfo(b);
  if (info?.format === 'jpeg') {
    const parts: Uint8Array[] = [b.slice(0, 2)];
    let orientation: number | null = null, insertAt = 1;
    for (const s of jpegSegments(b)) {
      if (s.marker === 0xda) { parts.push(b.slice(s.start)); break; }
      const drop = isExifSeg(b, s) || s.marker === 0xed || s.marker === 0xfe || (s.marker === 0xe1 && ascii(b, s.start + 4, 4) === 'http');
      if (isExifSeg(b, s)) orientation = parseExif(b.slice(s.start + 10, s.end)).orientation;
      if (!drop) parts.push(b.slice(s.start, s.end));
      if (!drop && s.marker === 0xe0 && parts.length === 2) insertAt = 2; // JFIF（APP0）の直後に EXIF を置く
    }
    if (o.keepOrientation !== false && orientation !== null && orientation >= 1 && orientation <= 8) {
      const exif = Uint8Array.of(0xff, 0xe1, 0x00, 0x22, 0x45, 0x78, 0x69, 0x66, 0, 0, 0x4d, 0x4d, 0, 0x2a, 0, 0, 0, 8, 0, 1, 0x01, 0x12, 0, 3, 0, 0, 0, 1, 0, orientation, 0, 0, 0, 0, 0, 0);
      parts.splice(insertAt, 0, exif);
    }
    return concat(parts);
  }
  if (info?.format === 'png') {
    const parts: Uint8Array[] = [b.slice(0, 8)];
    let p = 8;
    while (p + 12 <= b.length) {
      const len = u32(b, p);
      const end = p + 12 + len;
      if (end > b.length) throw new RangeError('truncated PNG');
      if (!PNG_DROP.has(ascii(b, p + 4, 4))) parts.push(b.slice(p, end));
      p = end;
    }
    if (p !== b.length) throw new RangeError('truncated PNG'); // 末尾に端数（途中で切れたチャンク）がある
    return concat(parts);
  }
  throw new RangeError('only JPEG and PNG are supported');
}
function concat(parts: Uint8Array[]): Uint8Array {
  const out = new Uint8Array(parts.reduce((n, x) => n + x.length, 0));
  let o = 0;
  for (const x of parts) (out.set(x, o), (o += x.length));
  return out;
}
