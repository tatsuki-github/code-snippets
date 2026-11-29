import { describe, expect, it } from 'vitest';
import { runVerifiedContainer } from './dockerVerifiedContainerRun';

const image = 'registry.example.com/app@sha256:' + 'a'.repeat(64);
const job = { name: 'job-1', image, entrypoint: '/app/run', args: ['--x'], memoryMiB: 256, cpus: 0.5, pids: 64 };
const ID = 'c'.repeat(64);
const inspectOf = (over: Record<string, unknown> = {}, host: Record<string, unknown> = {}) => [{
  Id: ID, Config: { User: '65532:65532' },
  HostConfig: { NetworkMode: 'none', Privileged: false, ReadonlyRootfs: true, Binds: null, PortBindings: {}, CapDrop: ['ALL'], CapAdd: null, SecurityOpt: ['no-new-privileges=true'],
    Memory: 268_435_456, MemorySwap: 268_435_456, NanoCpus: 500_000_000, PidsLimit: 64, PidMode: '', IpcMode: 'private', UTSMode: '', UsernsMode: '', PublishAllPorts: false,
    Devices: null, DeviceRequests: null, GroupAdd: null, Tmpfs: { '/tmp': 'rw,noexec,nosuid,nodev,size=16m' }, ...host },
  Mounts: [{ Type: 'tmpfs', Destination: '/tmp' }], ...over,
}];

function fakeDocker(o: { inspect?: unknown; createId?: string; failStart?: boolean; failRm?: boolean } = {}) {
  const calls: string[] = [];
  const docker = async (argv: string[]) => {
    calls.push(argv[0]!);
    if (argv[0] === 'create') return (o.createId ?? ID) + '\n';
    if (argv[0] === 'inspect') return JSON.stringify(o.inspect ?? inspectOf());
    if (argv[0] === 'start') { if (o.failStart) throw new Error('start failed'); return 'job output'; }
    if (argv[0] === 'rm') { if (o.failRm) throw new Error('rm failed'); return ''; }
    throw new Error('unexpected ' + argv[0]);
  };
  return { docker, calls };
}

describe('dockerVerifiedContainerRun', () => {
  it('作成 → 隔離の実測確認 → 実行 → 削除の順で行い、出力を返す', async () => {
    const f = fakeDocker();
    expect(await runVerifiedContainer(job, [image], f.docker)).toBe('job output');
    expect(f.calls).toEqual(['create', 'inspect', 'start', 'rm']);
  });
  it('実際の設定が隔離条件を満たさなければ、起動せずに削除して拒否する', async () => {
    const f = fakeDocker({ inspect: inspectOf({}, { NetworkMode: 'bridge' }) });
    await expect(runVerifiedContainer(job, [image], f.docker)).rejects.toThrow('Docker isolation check failed: network');
    expect(f.calls).toEqual(['create', 'inspect', 'rm']);
  });
  it('検査結果の ID が作成したコンテナと違う・結果が 1 件でないなら拒否して削除する', async () => {
    const f = fakeDocker({ inspect: inspectOf({ Id: 'd'.repeat(64) }) });
    await expect(runVerifiedContainer(job, [image], f.docker)).rejects.toThrow('inspection identity');
    expect(f.calls.at(-1)).toBe('rm');
    const g = fakeDocker({ inspect: [] });
    await expect(runVerifiedContainer(job, [image], g.docker)).rejects.toThrow('inspection identity');
  });
  it('作成で得た ID が 64 桁の 16 進でなければ、何も実行しない。承認されていないイメージは Docker を呼ぶ前に拒否する', async () => {
    const f = fakeDocker({ createId: 'oops' });
    await expect(runVerifiedContainer(job, [image], f.docker)).rejects.toThrow('Unexpected Docker container ID');
    expect(f.calls).toEqual(['create']);
    const g = fakeDocker();
    await expect(runVerifiedContainer(job, [], g.docker)).rejects.toThrow('not approved');
    expect(g.calls).toEqual([]);
  });
  it('実行が失敗しても削除する。実行と削除の両方が失敗したら、両方の原因を返す', async () => {
    const f = fakeDocker({ failStart: true });
    await expect(runVerifiedContainer(job, [image], f.docker)).rejects.toThrow('start failed');
    expect(f.calls).toEqual(['create', 'inspect', 'start', 'rm']);
    const both = await runVerifiedContainer(job, [image], fakeDocker({ failStart: true, failRm: true }).docker).catch((e) => e);
    expect(both).toBeInstanceOf(AggregateError);
    expect((both as AggregateError).errors).toHaveLength(2);
  });
  it('成功したのに削除に失敗したら、削除の失敗を伝える（残留を見逃さない）', async () => {
    await expect(runVerifiedContainer(job, [image], fakeDocker({ failRm: true }).docker)).rejects.toThrow('rm failed');
  });
});
