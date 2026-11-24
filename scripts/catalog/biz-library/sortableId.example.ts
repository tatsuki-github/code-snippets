import { ulid, ulidTime, uuidv7, uuidv7Time } from './sortableId';

// 注文の主キー（DB の uuid 型にそのまま入る）
const orderId = uuidv7();
console.log(orderId); // 例: 019b5b2e-6a10-7c3f-9a51-2f0c7d1e8b44
console.log(new Date(uuidv7Time(orderId)!).toISOString()); // 作成時刻

// URL に出す短めの ID（26 文字・大文字英数字）
const fileId = ulid();
console.log(fileId, new Date(ulidTime(fileId)!).toISOString());

// 同じミリ秒に大量に作っても、作った順に並ぶ
const ids = Array.from({ length: 1000 }, () => uuidv7());
console.log(ids.every((id, i) => i === 0 || ids[i - 1]! < id)); // true
