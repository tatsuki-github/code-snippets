import { ReadState, badgeText } from './readReceipts';

const rs = new ReadState();
const messages = [
  { seq: 1, authorId: 'u2' }, { seq: 2, authorId: 'u1' }, { seq: 3, authorId: 'u2', mentions: ['u1'] }, { seq: 4, authorId: 'u3' },
];
console.log(rs.unread('u1', 'room-1', messages)); // 自分の発言(2)を除く 3 件、メンション 1、最初の未読は 1
rs.markRead('u1', 'room-1', 3);
console.log(badgeText(rs.unread('u1', 'room-1', messages).count)); // '1'
