import { emptyState, flush, process } from './windowAgg';

const o = { windowMs: 60_000, latenessMs: 30_000 }; // 1 分窓、30 秒までの遅れを許す
const ev = (id: string, at: string, value = 1) => ({ id, at: `2026-11-09T10:${at}Z`, key: 'error', value });
let r = process(emptyState(), [ev('a', '00:10'), ev('b', '00:50'), ev('b', '00:50'), ev('c', '01:05')], o);
console.log(r.closed.length, r.duplicates.length); // 0 1: まだ 10:00 台の窓は確定しない
r = process(r.state, [ev('d', '01:40'), ev('late', '00:20')], o); // 01:40 で 10:00 の窓が確定。00:20 は遅れすぎ
console.log(r.closed.map((c) => `${new Date(c.start).toISOString()} n=${c.count}`), r.late.map((e) => e.id)); // 10:00 窓 n=2、late
console.log(flush(r.state).closed.length); // 終わりに残りを確定
