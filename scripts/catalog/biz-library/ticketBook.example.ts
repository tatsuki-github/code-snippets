import { TicketBook, rescheduleAllowed } from './ticketBook';

const book = new TicketBook();
book.add('p1', 10, '2026-06-30'); // 10 枚つづり（6/30 まで）
book.add('p2', 5, '2026-09-30');
console.log(book.use(3, '2026-05-01', 'booking-1')); // 期限が近い p1 から 3 枚
console.log(book.balance('2026-07-01')); // 6/30 を過ぎると p1 は失効: 5
console.log(book.expiringSoon('2026-06-10', 30)); // p1 の残り 7 枚が 6/30 に失効
console.log(rescheduleAllowed('2026-05-10', '2026-05-20', { windowDays: 14 })); // 振替可（締切 5/24）
