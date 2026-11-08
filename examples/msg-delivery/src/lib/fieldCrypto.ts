import { createCipheriv, createDecipheriv, createHmac, randomBytes } from 'node:crypto';

/**
 * 個人情報の項目単位の暗号化（AES-256-GCM）と、暗号化したまま完全一致で検索するためのブラインドインデックス（HMAC）。
 * DB のバックアップや SQL ダンプが漏れても、受給者証番号・マイナンバー・住所などを読めないようにする。
 * 保存形式 `v1.<鍵ID>.<iv>.<暗号文+タグ>` に鍵 ID を含めるので、鍵を追加しても古いデータを読め、順次入れ替えられる（ローテーション）。
 * 鍵そのものは環境変数やシークレット管理で渡し、DB やリポジトリに置かないこと。
 */
export type KeyEntry = { id: string; key: Uint8Array | string }; // string は base64（32 バイト）
const b64u = (b: Uint8Array) => Buffer.from(b).toString('base64url');
const fromB64u = (s: string) => Buffer.from(s, 'base64url');

function toKey(k: Uint8Array | string): Buffer {
  const b = typeof k === 'string' ? Buffer.from(k, 'base64') : Buffer.from(k);
  if (b.length !== 32) throw new RangeError('encryption key must be 32 bytes (AES-256)');
  return b;
}

export class FieldCryptoError extends Error {
  constructor(message: string, public readonly code: 'malformed' | 'unknown_key' | 'auth_failed') {
    super(message);
    this.name = 'FieldCryptoError';
  }
}

/** 暗号化・復号を行う。keys に過去の鍵を残したまま activeId を新しい鍵にすると、新規の書き込みだけが新しい鍵になる。 */
export function createFieldCipher(keys: readonly KeyEntry[], activeId: string) {
  const map = new Map<string, Buffer>();
  for (const k of keys) {
    if (!/^[A-Za-z0-9_-]{1,32}$/.test(k.id) || map.has(k.id)) throw new RangeError('invalid or duplicate key id');
    map.set(k.id, toKey(k.key));
  }
  if (!map.has(activeId)) throw new RangeError('activeId is not in keys');

  return {
    /** aad（関連データ）に行 ID や列名を渡すと、暗号文を別の行・列へ貼り替えても復号に失敗する。 */
    encrypt(plain: string, aad = ''): string {
      const iv = randomBytes(12);
      const c = createCipheriv('aes-256-gcm', map.get(activeId)!, iv);
      c.setAAD(Buffer.from(aad));
      const ct = Buffer.concat([c.update(plain, 'utf8'), c.final(), c.getAuthTag()]);
      return `v1.${activeId}.${b64u(iv)}.${b64u(ct)}`;
    },
    decrypt(token: string, aad = ''): string {
      const parts = token.split('.');
      if (parts.length !== 4 || parts[0] !== 'v1') throw new FieldCryptoError('malformed token', 'malformed');
      const key = map.get(parts[1]!);
      if (!key) throw new FieldCryptoError(`unknown key id: ${parts[1]}`, 'unknown_key');
      const iv = fromB64u(parts[2]!);
      const data = fromB64u(parts[3]!);
      if (iv.length !== 12 || data.length < 16) throw new FieldCryptoError('malformed token', 'malformed');
      try {
        const d = createDecipheriv('aes-256-gcm', key, iv);
        d.setAAD(Buffer.from(aad));
        d.setAuthTag(data.subarray(data.length - 16));
        return Buffer.concat([d.update(data.subarray(0, data.length - 16)), d.final()]).toString('utf8');
      } catch {
        throw new FieldCryptoError('decryption failed (wrong key, wrong aad, or tampered data)', 'auth_failed');
      }
    },
    /** 古い鍵で暗号化されたデータか（バッチで再暗号化する対象の判定）。 */
    needsRotation: (token: string) => token.split('.')[1] !== activeId,
  };
}

/**
 * 暗号化した列を「完全一致」で検索するための索引値（HMAC-SHA256）。暗号文は毎回変わるので検索に使えない。
 * 値は検索前に正規化（全角→半角・空白除去など）して渡す。秘密は暗号鍵とは別のものを使う。前方一致・部分一致はできない。
 */
export const blindIndex = (secret: string | Uint8Array, value: string): string => {
  if (typeof secret === 'string' ? secret.length < 16 : secret.length < 16) throw new RangeError('secret is too short');
  return createHmac('sha256', secret).update(value.normalize('NFKC')).digest('hex');
};

/** 表示用に末尾 keep 文字だけ残してマスクする（例: ******7890）。短い値は全部マスクする。 */
export function maskTail(value: string, keep = 4): string {
  const chars = [...value];
  if (chars.length <= keep) return '*'.repeat(chars.length);
  return '*'.repeat(chars.length - keep) + chars.slice(-keep).join('');
}
