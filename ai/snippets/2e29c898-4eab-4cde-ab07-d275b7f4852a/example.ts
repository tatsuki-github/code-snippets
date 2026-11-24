import { apiKeyFromHeaders, issueApiKey, rotateApiKey, verifyApiKey, type StoredApiKey } from './apiKeys';

// 保存先の代わり（本番は DB。id を主キー、hash を保存する）
const db = new Map<string, StoredApiKey>();

// 1) 管理画面で発行。plaintext は画面に 1 回だけ表示し、record を保存する
const { plaintext, record } = await issueApiKey({ ownerId: 'org_42', scopes: ['orders:read', 'orders:write'] });
db.set(record.id, record);
console.log(plaintext.slice(0, 8), '…', record.last4); // sk_live_ … xxxx

// 2) API の入口で検証する
const req = new Request('https://api.example.com/v1/orders', { headers: { authorization: `Bearer ${plaintext}` } });
const result = await verifyApiKey(apiKeyFromHeaders(req.headers), async (id) => db.get(id), { requiredScopes: ['orders:read'] });
console.log(result.ok); // true（失敗時は result.status の 401 / 403 で返す）

// 3) ローテーション: 新しいキーを渡し、古いキーは 7 日間だけ使える
const rotated = await rotateApiKey(record);
db.set(rotated.record.id, rotated.record);
db.set(rotated.previous.id, rotated.previous);
