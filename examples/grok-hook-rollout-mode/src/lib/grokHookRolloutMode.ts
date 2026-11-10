type Mode = 'shadow' | 'allow_on_failure' | 'block_on_failure';
type Result = 'allow' | 'deny' | 'check_failed';

export function simulateGrokHookMode(mode: Mode, result: Result) {
  if (!['shadow', 'allow_on_failure', 'block_on_failure'].includes(mode) ||
      !['allow', 'deny', 'check_failed'].includes(result)) throw new TypeError('Invalid hook mode or result');
  if (result === 'allow') return { proceed: true, audit: null };
  if (result === 'deny') return { proceed: mode === 'shadow', audit: 'denied' };
  const proceed = mode !== 'block_on_failure';
  return { proceed, audit: proceed ? 'failed_open' : 'failed_closed' };
}
