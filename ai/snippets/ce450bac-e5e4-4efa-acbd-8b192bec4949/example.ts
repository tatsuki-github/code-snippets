import { lookup } from 'node:dns/promises';
import { isPublicHttpsUrl, isPublicHttpUrl, resolvesToPublic } from './safeUrl';

console.log(isPublicHttpUrl('https://example.com/a')); // true
console.log(isPublicHttpUrl('http://169.254.169.254/latest/meta-data/')); // false（クラウドのメタデータ）
console.log(isPublicHttpUrl('http://2130706433/')); // false（127.0.0.1 の別表記）
console.log(isPublicHttpsUrl('http://example.com/')); // false（https のみ）

// 利用者が登録した Webhook の宛先は、登録時にも送信直前にも検査する（登録後に DNS が内部 IP へ変わる場合がある）
const check = await resolvesToPublic('https://hooks.example.com/in', async (host) => (await lookup(host, { all: true })).map((r) => r.address));
console.log(check.ok, check.addresses);
