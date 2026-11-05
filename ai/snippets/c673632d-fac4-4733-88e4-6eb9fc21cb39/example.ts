import { availableSlots, fromJst } from './bookingSlots';

// 2030-03-04(月) の店舗: 9:00-18:00、30 分刻み、同時 1 件。60 分メニュー（後片付け 10 分）
const booked = [{ start: fromJst('2030-03-04', '10:00'), end: fromJst('2030-03-04', '11:10') }]; // 予約済み（片付け込みの終了時刻）
const slots = availableSlots('2030-03-04', { openTime: '09:00', closeTime: '18:00', slotMinutes: 30, capacity: 1, minLeadMinutes: 60 }, 60, 10, booked, new Date('2030-03-01T00:00:00Z'));
console.log(slots.map((s) => s.time).join(' ')); // 営業日・祝日・臨時休業の判定は呼び出し側で行う
