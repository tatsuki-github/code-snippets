import { lastDeparture, nextDepartures, parseServiceTime, type Trip } from './timetable';

const trip = (id: string, t: string, dayTypes = ['weekday']): Trip => ({ id, route: 'A線', dest: '終点', minutes: parseServiceTime(t), dayTypes });
const trips = [trip('t1', '23:50'), trip('t2', '24:20'), trip('t3', '5:10')];
const dayType = () => 'weekday';
// 0:10(日付は 11/10)の時点では、前日(11/9)の運行日に属する 24:20 の発車がまだ来る
console.log(nextDepartures(trips, { date: '2026-11-10', time: '00:10' }, { dayType, count: 2 }).map((d) => `${d.date} ${d.time} ${d.trip.id}`)); // 11/10 00:20 t2、11/10 05:10 t3
console.log(lastDeparture(trips, '2026-11-09', { dayType })?.time); // 00:20(運行日 11/9 の終電は暦では翌日)
