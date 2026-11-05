/** Short burst of updateNodeInternals ticks during handle layout transitions (M7). */
export function runNodeInternalsRefreshBurst(
  tick: () => void,
  options?: { intervalMs?: number; durationMs?: number },
): () => void {
  const intervalMs = options?.intervalMs ?? 16;
  const durationMs = options?.durationMs ?? 1000;
  const interval = setInterval(tick, intervalMs);
  const timeout = setTimeout(() => clearInterval(interval), durationMs);
  return () => {
    clearInterval(interval);
    clearTimeout(timeout);
  };
}

/** Poll a stop flag during in-flight node API calls; always call the returned disposer. */
export function startStopFlagWatcher(
  shouldStop: () => boolean,
  onStop: () => void,
  intervalMs = 100,
): () => void {
  const interval = setInterval(() => {
    if (!shouldStop()) return;
    onStop();
    clearInterval(interval);
  }, intervalMs);
  return () => clearInterval(interval);
}
