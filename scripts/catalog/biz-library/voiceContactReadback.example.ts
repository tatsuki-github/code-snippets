import { confirmVoiceContact } from './voiceContactReadback';

export function run(s: { candidate: Parameters<typeof confirmVoiceContact>[0]; reply: Parameters<typeof confirmVoiceContact>[1] }) {
  return confirmVoiceContact(s.candidate, s.reply);
}
