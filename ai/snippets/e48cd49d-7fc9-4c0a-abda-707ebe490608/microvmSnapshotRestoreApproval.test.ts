import { describe, expect, it } from 'vitest';
import { chooseSandboxRestore } from './microvmSnapshotRestoreApproval';

const image = 'sha256:' + 'a'.repeat(64);
const target = { tenant: 't1', image, policyRevision: 3 };
const snap = (over = {}) => ({ ...target, id: 'snap-1', expiresAt: 2000, clean: true, ...over });

describe('microvmSnapshotRestoreApproval', () => {
  it('テナント・イメージ・方針の版がすべて一致する、未期限のきれいなスナップショットだけ復元する', () => {
    expect(chooseSandboxRestore(snap(), target, 1000)).toEqual({ source: 'snapshot', snapshotId: 'snap-1' });
  });
  it('スナップショットが無い・期限切れ（ちょうども）・きれいでない場合は、新規起動にする', () => {
    expect(chooseSandboxRestore(null, target, 1000)).toEqual({ source: 'clean_boot' });
    expect(chooseSandboxRestore(snap({ expiresAt: 1000 }), target, 1000)).toEqual({ source: 'clean_boot' });
    expect(chooseSandboxRestore(snap({ clean: false }), target, 1000)).toEqual({ source: 'clean_boot' });
  });
  it('別テナント・別イメージ・方針の版が違うスナップショットは使わない', () => {
    expect(chooseSandboxRestore(snap({ tenant: 't2' }), target, 1000).source).toBe('clean_boot');
    expect(chooseSandboxRestore(snap({ image: 'sha256:' + 'b'.repeat(64) }), target, 1000).source).toBe('clean_boot');
    expect(chooseSandboxRestore(snap({ policyRevision: 2 }), target, 1000).source).toBe('clean_boot');
  });
  it('壊れた ID・期限のスナップショットは新規起動にする（例外にしない）', () => {
    expect(chooseSandboxRestore(snap({ id: '' }), target, 1000).source).toBe('clean_boot');
    expect(chooseSandboxRestore(snap({ expiresAt: Number.NaN }), target, 1000).source).toBe('clean_boot');
  });
  it('復元先の指定が不正（イメージがダイジェストでない・版が 0・テナントなし）なら拒否する', () => {
    expect(() => chooseSandboxRestore(null, { ...target, image: 'latest' }, 1000)).toThrow('Invalid snapshot scope');
    expect(() => chooseSandboxRestore(null, { ...target, policyRevision: 0 }, 1000)).toThrow();
    expect(() => chooseSandboxRestore(null, { ...target, tenant: '' }, 1000)).toThrow();
  });
});
