import { serializeIcalEvents } from './eventIcal';

console.log(serializeIcalEvents([{
  uid: 'festival-2026@example.com',
  summary: '秋のイベント',
  start: '2026-11-14',
  end: '2026-11-16', // 14・15 日の終日イベント
}], '2026-11-10T00:00:00Z'));
