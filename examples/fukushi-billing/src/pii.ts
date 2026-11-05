import { blindIndex, createFieldCipher, type KeyEntry } from './lib/fieldCrypto';
import { toHalfWidthAscii } from './lib/kana';

/** 個人情報の暗号化まわり。aad に「表:列:行ID」を渡し、暗号文を別の行・列へ貼り替えても復号できないようにする。 */
export function createPii(keys: readonly KeyEntry[], activeId: string, indexSecret: string) {
  const c = createFieldCipher(keys, activeId);
  return {
    enc: (col: string, id: number | string, plain: string) => c.encrypt(plain, `recipients:${col}:${id}`),
    dec: (col: string, id: number | string, token: string) => c.decrypt(token, `recipients:${col}:${id}`),
    needsRotation: c.needsRotation,
    /** 受給者証番号の索引値。全角・空白を除いてから計算する。 */
    certIdx: (certNo: string) => blindIndex(indexSecret, normalizeCert(certNo)),
  };
}
export const normalizeCert = (s: string) => toHalfWidthAscii(s.normalize('NFKC')).replace(/[\s-]/g, '');
export type Pii = ReturnType<typeof createPii>;
