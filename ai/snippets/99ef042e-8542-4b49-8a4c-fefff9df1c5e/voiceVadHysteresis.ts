type Frame = { at: number; speech: number };

export function detectVoiceUtterances(frames: readonly Frame[]) {
  const events: { kind: 'start' | 'end'; at: number }[] = [];
  let last: number | undefined, high = 0, low = 0, active = false;
  for (const { at, speech } of frames) {
    if (!Number.isSafeInteger(at) || at < 0 || (last !== undefined && at !== last + 20) ||
        !Number.isFinite(speech) || speech < 0 || speech > 1) throw new TypeError('Invalid VAD frame sequence');
    last = at;
    if (!active) {
      high = speech >= 0.6 ? high + 1 : 0;
      if (high === 3) {
        events.push({ kind: 'start', at: at - 40 });
        active = true;
        low = 0;
      }
    } else {
      low = speech <= 0.3 ? low + 1 : 0;
      if (low === 4) {
        events.push({ kind: 'end', at: at - 60 });
        active = false;
        high = 0;
      }
    }
  }
  return { events, active };
}
