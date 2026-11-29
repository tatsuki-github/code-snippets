import { describe, expect, it } from 'vitest';
import { simulateGrokHookMode } from './grokHookRolloutMode';

describe('grokHookRolloutMode', () => {
  it('許可は、どのモードでも通し、監査の記録は不要', () => {
    for (const mode of ['shadow', 'allow_on_failure', 'block_on_failure'] as const)
      expect(simulateGrokHookMode(mode, 'allow')).toEqual({ proceed: true, audit: null });
  });
  it('拒否: shadow（様子見）は通すが記録に残し、他のモードは止める', () => {
    expect(simulateGrokHookMode('shadow', 'deny')).toEqual({ proceed: true, audit: 'denied' });
    expect(simulateGrokHookMode('allow_on_failure', 'deny')).toEqual({ proceed: false, audit: 'denied' });
    expect(simulateGrokHookMode('block_on_failure', 'deny')).toEqual({ proceed: false, audit: 'denied' });
  });
  it('チェック自体の失敗: block_on_failure だけが止め（fail closed）、他は通す（fail open）', () => {
    expect(simulateGrokHookMode('shadow', 'check_failed')).toEqual({ proceed: true, audit: 'failed_open' });
    expect(simulateGrokHookMode('allow_on_failure', 'check_failed')).toEqual({ proceed: true, audit: 'failed_open' });
    expect(simulateGrokHookMode('block_on_failure', 'check_failed')).toEqual({ proceed: false, audit: 'failed_closed' });
  });
  it('未知のモード・結果は拒否する', () => {
    expect(() => simulateGrokHookMode('off' as never, 'allow')).toThrow(TypeError);
    expect(() => simulateGrokHookMode('shadow', 'maybe' as never)).toThrow(TypeError);
  });
});
