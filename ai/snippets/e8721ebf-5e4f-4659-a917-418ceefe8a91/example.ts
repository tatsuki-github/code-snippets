import { findSlots, subtractSpans } from './meetingSlots';

const day = [{ start: '2026-11-10T09:00:00+09:00', end: '2026-11-10T18:00:00+09:00' }];
const interviewerA = { id: 'A', free: subtractSpans(day, [{ start: '2026-11-10T10:00:00+09:00', end: '2026-11-10T12:00:00+09:00' }]) };
const interviewerB = { id: 'B', free: subtractSpans(day, [{ start: '2026-11-10T09:00:00+09:00', end: '2026-11-10T11:00:00+09:00' }, { start: '2026-11-10T13:00:00+09:00', end: '2026-11-10T14:00:00+09:00' }]) };
const candidate = { id: 'candidate', free: day };
console.log(findSlots([interviewerA, interviewerB, candidate], { durationMin: 60, bufferMin: 15, limit: 3 }).map((s) => `${s.start} ${s.attendees}`)); // 12:30 など(前後 15 分の余裕込み)
