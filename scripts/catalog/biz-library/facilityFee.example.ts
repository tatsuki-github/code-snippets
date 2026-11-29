import { facilityFee } from './facilityFee';

const bands = [
  { from: '09:00', to: '12:00', unitMin: 60, unitPrice: 500 },
  { from: '12:00', to: '17:00', unitMin: 60, unitPrice: 600 },
  { from: '17:00', to: '22:00', unitMin: 60, unitPrice: 800 },
];
// 市外の営利利用（2 倍）・休日（1.2 倍）、10 円単位に切り上げ
console.log(facilityFee({ bands, start: '10:30', end: '13:00', category: { name: '市外・営利', multiplier: 2 }, holiday: true, holidayMultiplier: 1.2, roundTo: 10 }));
