import { planVoiceBargeIn } from './voiceBargeIn';

export function run(s: { playback: Parameters<typeof planVoiceBargeIn>[0]; interrupted: string }) {
  return { current: planVoiceBargeIn(s.playback, s.interrupted), stale: planVoiceBargeIn(s.playback, 'old') };
}
