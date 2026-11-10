import { planVoiceBookingHold } from './voiceBookingHold';

export function run(s: { rows: Parameters<typeof planVoiceBookingHold>[0]; request: Parameters<typeof planVoiceBookingHold>[1]; now: number }) {
  return planVoiceBookingHold(s.rows, s.request, s.now);
}
