import { checkImage, readImageInfo, readJpegExif, stripImageMetadata } from './imageMeta';

export function acceptUpload(bytes: Uint8Array) {
  const errors = checkImage(bytes, { maxBytes: 5 * 1024 * 1024, formats: ['jpeg', 'png'] });
  if (errors.length) throw new Error(`画像を受け付けられません: ${errors.join(', ')}`);

  const info = readImageInfo(bytes)!; // { format: 'jpeg', width: 4032, height: 3024 }
  if (info.format === 'jpeg' && readJpegExif(bytes).hasGps) console.log('位置情報つき写真 → 除去して保存する');

  // 公開する画像は撮影場所・端末情報を消す。向きは既定で残す(スマホ写真が横倒しにならない)。向きも消すなら { keepOrientation: false }
  return stripImageMetadata(bytes);
}
