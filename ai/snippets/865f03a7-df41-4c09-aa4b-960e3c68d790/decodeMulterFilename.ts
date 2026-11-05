/** multer/busboy が Latin-1 として解釈した UTF-8 ファイル名を復元する */
export function decodeMulterFilename(name: string): string {
  return Buffer.from(name, "latin1").toString("utf8");
}
