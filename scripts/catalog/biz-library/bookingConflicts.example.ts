import { canBook, findOverbooked } from './bookingConflicts';

const rooms = [
  { id: 'a', resource: '会議室A', start: 9 * 60, end: 10 * 60 }, // 分単位
  { id: 'b', resource: '会議室A', start: 9 * 60 + 30, end: 11 * 60 },
  { id: 'c', resource: '会議室B', start: 9 * 60, end: 10 * 60 },
];
console.log(findOverbooked(rooms)); // 会議室A の 9:30〜10:00 に a と b が重なる

// 利用後 15 分の清掃を入れる: 10:00 終了の次は 10:15 以降から
console.log(canBook(rooms, { id: 'd', resource: '会議室B', start: 10 * 60 + 5, end: 11 * 60 }, { buffer: 15 })); // { ok: false, conflictsWith: ['c'] }
