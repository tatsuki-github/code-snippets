import { writeFileSync } from 'node:fs';
import { externalSort } from './externalSort';

// 数 GB のアクセスログ（NDJSON）を、利用者 ID → 時刻の順に並べ替える（メモリは 10 万行分だけ使う）
writeFileSync('events.ndjson', ['{"user":"b","at":3}', '{"user":"a","at":2}', '{"user":"b","at":1}', '{"user":"a","at":1}'].join('\n'));

const r = await externalSort<{ user: string; at: number }>('events.ndjson', 'events.sorted.ndjson', {
  parse: (line) => JSON.parse(line),
  key: (e) => [e.user, e.at],
  maxRecordsInMemory: 100_000,
});
console.log(r); // { records: 4, written: 4, runs: 1 }

// 見出しつき CSV を 1 列目で並べ替え、重複するキーを 1 行にする
writeFileSync('customers.csv', 'id,name\n3,佐藤\n1,山田\n3,佐藤（重複）\n2,鈴木\n');
console.log(await externalSort('customers.csv', 'customers.sorted.csv', { header: true, unique: true, key: (line) => Number(line.split(',')[0]) }));
