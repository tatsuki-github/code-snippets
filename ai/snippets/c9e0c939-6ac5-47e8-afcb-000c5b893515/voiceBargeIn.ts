type Playback = { responseId: string; itemId: string; sentMs: number; playedMs: number; active: boolean };

export function planVoiceBargeIn(playback: Playback, interruptedResponse: string) {
  if (!playback.responseId || !playback.itemId || typeof playback.active !== 'boolean' ||
      ![playback.sentMs, playback.playedMs].every((n) => Number.isSafeInteger(n) && n >= 0) ||
      playback.playedMs > playback.sentMs) throw new TypeError('Invalid voice playback position');
  if (!playback.active || playback.responseId !== interruptedResponse) return { kind: 'ignore' } as const;
  return { kind: 'interrupt', responseId: playback.responseId, clearAudio: true,
    truncate: { itemId: playback.itemId, audioEndMs: playback.playedMs } } as const;
}
