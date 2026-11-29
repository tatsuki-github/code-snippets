import { describe, expect, it } from 'vitest';
import { classifyDockerJob } from './dockerJobExitOutcome';

const st = (o: Partial<Parameters<typeof classifyDockerJob>[0]> = {}) => ({ Status: 'exited' as const, ExitCode: 0, OOMKilled: false, Error: '', ...o });

describe('classifyDockerJob（コンテナの終了状態を、再試行の判断に使える結果にする）', () => {
  it('正常終了（終了コード 0）は succeeded。0 以外はアプリのエラー（コードつき）', () => {
    expect(classifyDockerJob(st(), false)).toEqual({ result: 'succeeded', code: 0 });
    expect(classifyDockerJob(st({ ExitCode: 2 }), false)).toEqual({ result: 'application_error', code: 2 });
    expect(classifyDockerJob(st({ ExitCode: 255 }), false)).toEqual({ result: 'application_error', code: 255 });
  });
  it('実行中は running（取り消しの指定より優先）、作成済みで未開始は pending', () => {
    expect(classifyDockerJob(st({ Status: 'running' }), false)).toEqual({ result: 'running' });
    expect(classifyDockerJob(st({ Status: 'running' }), true)).toEqual({ result: 'running' });
    expect(classifyDockerJob(st({ Status: 'created' }), false)).toEqual({ result: 'pending' });
  });
  it('取り消した場合は cancelled（終了コードが 137 でも失敗と区別する）', () => {
    expect(classifyDockerJob(st({ ExitCode: 137 }), true)).toEqual({ result: 'cancelled' });
  });
  it('メモリ不足で落ちた（OOMKilled）は終了コードに関わらず out_of_memory', () => {
    expect(classifyDockerJob(st({ ExitCode: 137, OOMKilled: true }), false)).toEqual({ result: 'out_of_memory' });
    expect(classifyDockerJob(st({ ExitCode: 0, OOMKilled: true }), false)).toEqual({ result: 'out_of_memory' });
  });
  it('起動できない・ランタイムのエラー（Error あり・dead）は runtime_error（アプリのエラーと区別する）', () => {
    expect(classifyDockerJob(st({ Error: 'OCI runtime create failed', ExitCode: 127 }), false)).toEqual({ result: 'runtime_error' });
    expect(classifyDockerJob(st({ Status: 'dead' }), false)).toEqual({ result: 'runtime_error' });
  });
  it('判定の優先順位: running > cancelled > OOM > runtime_error', () => {
    expect(classifyDockerJob(st({ OOMKilled: true, Error: 'x' }), true)).toEqual({ result: 'cancelled' });
    expect(classifyDockerJob(st({ OOMKilled: true, Error: 'x' }), false)).toEqual({ result: 'out_of_memory' });
  });
  it('不正な状態・終了コード（負・256 以上・非整数）・型違いは Error', () => {
    expect(() => classifyDockerJob(st({ Status: 'paused' as never }), false)).toThrow();
    expect(() => classifyDockerJob(st({ ExitCode: -1 }), false)).toThrow();
    expect(() => classifyDockerJob(st({ ExitCode: 256 }), false)).toThrow();
    expect(() => classifyDockerJob(st({ ExitCode: 1.5 }), false)).toThrow();
    expect(() => classifyDockerJob(st({ OOMKilled: 'no' as never }), false)).toThrow();
    expect(() => classifyDockerJob(st({ Error: null as never }), false)).toThrow();
    expect(() => classifyDockerJob(st(), 'no' as never)).toThrow();
  });
});
