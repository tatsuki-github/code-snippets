import { randomBytes } from 'node:crypto';
import { blindIndex, createFieldCipher, maskTail } from './fieldCrypto';

// 鍵は環境変数などから渡す（ここでは例として生成）。openssl rand -base64 32 で作れる
const cipher = createFieldCipher([{ id: 'k2025', key: randomBytes(32).toString('base64') }], 'k2025');
const INDEX_SECRET = process.env.INDEX_SECRET ?? 'change-me-to-another-long-secret';

// 保存: 暗号文 + 検索用の索引値。aad に「表名:列名:行ID」を入れて、別の行への貼り替えを防ぐ
const stored = { enc: cipher.encrypt('0123456789', 'recipients:cert_no:42'), idx: blindIndex(INDEX_SECRET, '0123456789') };
// 検索: 入力値の索引値で完全一致検索 → ヒットした行の暗号文を復号
console.log(blindIndex(INDEX_SECRET, '０１２３４５６７８９') === stored.idx); // true（全角でも同じ）
console.log(maskTail(cipher.decrypt(stored.enc, 'recipients:cert_no:42'))); // ******6789

// aad に行 ID を使うなら、行を作ってから暗号化する（同じトランザクション内で）:
//   const id = insert({ cert_idx: blindIndex(INDEX_SECRET, cert), cert_enc: '' });
//   update(id, { cert_enc: cipher.encrypt(cert, `recipients:cert_no:${id}`) });
