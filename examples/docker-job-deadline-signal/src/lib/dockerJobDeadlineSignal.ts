type Run = { attempt: number; deadline: number; stoppedAt: number | null; finished: boolean };

export function decideContainerStop(run: Run, expectedAttempt: number, now: number, graceMs: number, cancel: boolean) {
  if (![run.attempt, expectedAttempt, run.deadline, now, graceMs].every(Number.isSafeInteger) ||
      run.attempt < 1 || expectedAttempt < 1 || graceMs < 1 ||
      (run.stoppedAt !== null && (!Number.isSafeInteger(run.stoppedAt) || run.stoppedAt > now))) {
    throw new RangeError('Invalid stop timeline');
  }
  if (run.attempt !== expectedAttempt || run.finished) return 'ignore';
  if (run.stoppedAt !== null) return now - run.stoppedAt >= graceMs ? 'kill' : 'wait';
  return cancel || now >= run.deadline ? 'stop' : 'wait';
}
