import { describe, expect, it } from 'vitest';
import { planDockerIsolatedJob } from './dockerIsolatedJobArgv';

const image = 'registry.example.com/app@sha256:' + 'a'.repeat(64);
const job = (over = {}) => ({ name: 'job-1', image, entrypoint: '/app/run', args: ['--x', 'y z'], memoryMiB: 256, cpus: 0.5, pids: 64, ...over });

describe('dockerIsolatedJobArgv', () => {
  it('隔離（ネットワークなし・読み取り専用・権限なし）と資源制限つきの docker create 引数を返す', () => {
    const argv = planDockerIsolatedJob(job(), [image]);
    expect(argv[0]).toBe('create');
    for (const flag of ['--network=none', '--read-only', '--cap-drop=ALL', '--security-opt=no-new-privileges=true', '--pull=never', '--user=65532:65532', '--memory=256m', '--memory-swap=256m', '--cpus=0.50', '--pids-limit=64'])
      expect(argv, flag).toContain(flag);
  });
  it('エントリポイント・イメージ・引数は末尾にそのまま並べる（引数をシェルで解釈させない）', () => {
    expect(planDockerIsolatedJob(job(), [image]).slice(-5)).toEqual(['--entrypoint', '/app/run', image, '--x', 'y z']);
  });
  it('承認されていないイメージ・ダイジェストなしのタグ指定・不正なジョブ名は拒否する', () => {
    expect(() => planDockerIsolatedJob(job(), [])).toThrow('not approved');
    expect(() => planDockerIsolatedJob(job({ image: 'app:latest' }), ['app:latest'])).toThrow('not approved');
    expect(() => planDockerIsolatedJob(job({ name: 'Bad Name' }), [image])).toThrow('not approved');
  });
  it('相対パスのエントリポイント・NUL を含む引数・多すぎる引数は拒否する', () => {
    expect(() => planDockerIsolatedJob(job({ entrypoint: 'run' }), [image])).toThrow(TypeError);
    expect(() => planDockerIsolatedJob(job({ entrypoint: '/app/../bin/sh' }), [image])).toThrow(TypeError);
    expect(() => planDockerIsolatedJob(job({ args: ['a\0b'] }), [image])).toThrow(TypeError);
    expect(() => planDockerIsolatedJob(job({ args: Array(33).fill('x') }), [image])).toThrow(TypeError);
  });
  it('資源の上限・下限の外は拒否する', () => {
    expect(() => planDockerIsolatedJob(job({ memoryMiB: 16 }), [image])).toThrow(RangeError);
    expect(() => planDockerIsolatedJob(job({ memoryMiB: 5000 }), [image])).toThrow(RangeError);
    expect(() => planDockerIsolatedJob(job({ cpus: 5 }), [image])).toThrow(RangeError);
    expect(() => planDockerIsolatedJob(job({ pids: 4 }), [image])).toThrow(RangeError);
  });
});
