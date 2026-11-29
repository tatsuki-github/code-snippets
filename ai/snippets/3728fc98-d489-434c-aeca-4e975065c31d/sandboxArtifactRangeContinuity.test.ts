import { describe, expect, it } from 'vitest';
import { continueSandboxDownload } from './sandboxArtifactRangeContinuity';

const progress = (over = {}) => ({ offset: 100, total: 1000, etag: '"v1"', ...over });
const resp = (over = {}) => ({ status: 206, etag: '"v1"', range: 'bytes 100-199/1000', bodyBytes: 100, ...over });

describe('sandboxArtifactRangeContinuity', () => {
  it('続きの範囲が、中断した位置から同じファイルのものなら、次の位置へ進める', () => {
    expect(continueSandboxDownload(progress(), resp())).toEqual({ offset: 200, complete: false });
  });
  it('最後の範囲を受け取れば complete', () => {
    expect(continueSandboxDownload(progress({ offset: 900 }), resp({ range: 'bytes 900-999/1000', bodyBytes: 100 }))).toEqual({ offset: 1000, complete: true });
  });
  it('206 以外（全体が返ってきた等）・ETag が変わった（ファイルが差し替わった）場合は拒否する', () => {
    expect(() => continueSandboxDownload(progress(), resp({ status: 200 }))).toThrow('identity or range changed');
    expect(() => continueSandboxDownload(progress(), resp({ etag: '"v2"' }))).toThrow('identity or range changed');
    expect(() => continueSandboxDownload(progress(), resp({ range: 'invalid' }))).toThrow('identity or range changed');
  });
  it('開始位置が続きでない（飛ぶ・戻る）・全体の大きさが変わった・範囲が全体を超える・本文の長さが範囲と合わない場合は拒否する', () => {
    for (const bad of [{ range: 'bytes 101-200/1000' }, { range: 'bytes 0-99/1000', bodyBytes: 100 }, { range: 'bytes 100-199/2000' }, { range: 'bytes 100-1000/1000', bodyBytes: 901 }, { bodyBytes: 99 }, { range: 'bytes 100-50/1000', bodyBytes: 1 }])
      expect(() => continueSandboxDownload(progress(), resp(bad)), JSON.stringify(bad)).toThrow('Invalid download chunk bounds');
  });
  it('再開の状態が不正（すでに全部取得済み・引用符のない ETag・負のオフセット）なら拒否する', () => {
    expect(() => continueSandboxDownload(progress({ offset: 1000 }), resp())).toThrow('Invalid partial download state');
    expect(() => continueSandboxDownload(progress({ etag: 'v1' }), resp({ etag: 'v1' }))).toThrow('Invalid partial download state');
    expect(() => continueSandboxDownload(progress({ offset: -1 }), resp())).toThrow('Invalid partial download state');
  });
});
