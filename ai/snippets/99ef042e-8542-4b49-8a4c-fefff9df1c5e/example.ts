import { detectVoiceUtterances } from './voiceVadHysteresis';

export function run(s: { frames: Parameters<typeof detectVoiceUtterances>[0] }) {
  return detectVoiceUtterances(s.frames);
}
