import { gaps, ipv4FromNum, ipv4Range, maxOverlap, subtract, type Interval } from './intervalOps';

// 時刻は「その日の 0 時からの分」で表す
const hm = (s: string) => Number(s.slice(0, 2)) * 60 + Number(s.slice(3));
const fmt = ([a, b]: Interval) => `${String(Math.floor(a / 60)).padStart(2, '0')}:${String(a % 60).padStart(2, '0')}-${String(Math.floor(b / 60)).padStart(2, '0')}:${String(b % 60).padStart(2, '0')}`;

// 営業時間 − 休憩 − 予約済み = 予約できる時間（30 分未満の隙間は出さない）
const open: Interval[] = [[hm('09:00'), hm('18:00')]];
const busy: Interval[] = [[hm('12:00'), hm('13:00')], [hm('10:00'), hm('10:45')], [hm('10:30'), hm('11:00')], [hm('16:50'), hm('17:40')]];
console.log(gaps(busy, open[0]!, 30).map(fmt)); // ['09:00-10:00', '11:00-12:00', '13:00-16:50']
console.log(subtract(open, busy).map(fmt));

// 会議室の同時使用の最大数
console.log(maxOverlap([[hm('09:00'), hm('10:00')], [hm('09:30'), hm('11:00')], [hm('09:45'), hm('09:50')]])); // { count: 3, during: [[585, 590]] }

// 許可する IP の範囲から、遮断したい範囲を除く
const allowed = subtract([ipv4Range('10.0.0.0/24')], [ipv4Range('10.0.0.100-10.0.0.199')]);
console.log(allowed.map(([a, b]) => `${ipv4FromNum(a)}-${ipv4FromNum(b - 1)}`)); // ['10.0.0.0-10.0.0.99', '10.0.0.200-10.0.0.255']
