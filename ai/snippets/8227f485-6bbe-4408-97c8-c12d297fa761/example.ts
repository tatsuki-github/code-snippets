import { assembleVoiceTranscript } from './voiceTranscriptRevisions';

export function run(s: { events: Parameters<typeof assembleVoiceTranscript>[0] }) {
  return assembleVoiceTranscript(s.events);
}
