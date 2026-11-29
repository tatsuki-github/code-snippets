import { describe, expect, it } from 'vitest';
import { inspectDockerIsolation } from './dockerJobRuntimeInspection';

const compliant = () => ({
  Config: { User: '65532:65532' as string, Healthcheck: undefined as { Test?: string[] } | undefined },
  HostConfig: {
    NetworkMode: 'none', Privileged: false, ReadonlyRootfs: true, Binds: null as unknown[] | null, PortBindings: {} as Record<string, unknown> | null,
    CapDrop: ['ALL'] as string[] | null, CapAdd: null as string[] | null, SecurityOpt: ['no-new-privileges=true'] as string[] | null,
    Memory: 268_435_456, MemorySwap: 268_435_456, NanoCpus: 500_000_000, PidsLimit: 64, PidMode: '', IpcMode: 'private', UTSMode: '', UsernsMode: '',
    PublishAllPorts: false, Devices: null as unknown[] | null, DeviceRequests: null as unknown[] | null, GroupAdd: null as unknown[] | null,
    Tmpfs: { '/tmp': 'rw,noexec,nosuid,nodev,size=16m' } as Record<string, string> | null,
  },
  Mounts: [{ Type: 'tmpfs', Destination: '/tmp' }],
});

describe('dockerJobRuntimeInspection', () => {
  it('すべての隔離条件を満たすコンテナなら、問題なし（空の一覧）', () => {
    expect(inspectDockerIsolation(compliant())).toEqual([]);
  });
  it('root や UID 0 で動く（ユーザー指定なし・0:0）場合は user', () => {
    for (const User of ['', '0:0', 'root', '1000']) { const v = compliant(); v.Config.User = User; expect(inspectDockerIsolation(v), User).toEqual(['user']); }
  });
  it('ネットワーク（none 以外）・ポート公開は network', () => {
    let v = compliant(); v.HostConfig.NetworkMode = 'bridge'; expect(inspectDockerIsolation(v)).toEqual(['network']);
    v = compliant(); v.HostConfig.PortBindings = { '80/tcp': [{ HostPort: '80' }] }; expect(inspectDockerIsolation(v)).toEqual(['network']);
    v = compliant(); v.HostConfig.PublishAllPorts = true; expect(inspectDockerIsolation(v)).toEqual(['network']);
  });
  it('特権・capability の追加や削除漏れ・デバイス・ホストの名前空間の共有・no-new-privileges なし・ヘルスチェックは privileges', () => {
    const cases: ((v: ReturnType<typeof compliant>) => void)[] = [
      (v) => { v.HostConfig.Privileged = true; }, (v) => { v.HostConfig.CapDrop = []; }, (v) => { v.HostConfig.CapAdd = ['SYS_ADMIN']; },
      (v) => { v.HostConfig.SecurityOpt = null; }, (v) => { v.HostConfig.PidMode = 'host'; }, (v) => { v.HostConfig.IpcMode = 'host'; },
      (v) => { v.HostConfig.Devices = [{}]; }, (v) => { v.HostConfig.GroupAdd = ['docker']; }, (v) => { v.Config.Healthcheck = { Test: ['CMD', 'curl', 'x'] }; },
    ];
    for (const [i, change] of cases.entries()) { const v = compliant(); change(v); expect(inspectDockerIsolation(v), String(i)).toEqual(['privileges']); }
    const none = compliant(); none.Config.Healthcheck = { Test: ['NONE'] };
    expect(inspectDockerIsolation(none)).toEqual([]);
  });
  it('書き込み可能なルート・バインドマウント・/tmp 以外のマウント・/tmp の設定違いは filesystem', () => {
    let v = compliant(); v.HostConfig.ReadonlyRootfs = false; expect(inspectDockerIsolation(v)).toEqual(['filesystem']);
    v = compliant(); v.HostConfig.Binds = ['/:/host']; expect(inspectDockerIsolation(v)).toEqual(['filesystem']);
    v = compliant(); v.Mounts.push({ Type: 'bind', Destination: '/data' }); expect(inspectDockerIsolation(v)).toEqual(['filesystem']);
    v = compliant(); v.HostConfig.Tmpfs = { '/tmp': 'rw,size=999m' }; expect(inspectDockerIsolation(v)).toEqual(['filesystem']);
  });
  it('メモリ・CPU・プロセス数の上限が無い、スワップがメモリと違うものは limits', () => {
    let v = compliant(); v.HostConfig.Memory = 0; v.HostConfig.MemorySwap = 0; expect(inspectDockerIsolation(v)).toEqual(['limits']);
    v = compliant(); v.HostConfig.MemorySwap = 536_870_912; expect(inspectDockerIsolation(v)).toEqual(['limits']);
    v = compliant(); v.HostConfig.PidsLimit = -1; expect(inspectDockerIsolation(v)).toEqual(['limits']);
    v = compliant(); v.HostConfig.NanoCpus = 0; expect(inspectDockerIsolation(v)).toEqual(['limits']);
  });
  it('複数の問題は、すべての区分を並べる。不正な検査結果は拒否する', () => {
    const v = compliant(); v.Config.User = ''; v.HostConfig.NetworkMode = 'host'; v.HostConfig.ReadonlyRootfs = false;
    expect(inspectDockerIsolation(v)).toEqual(['user', 'network', 'filesystem']);
    expect(() => inspectDockerIsolation({ Config: null, HostConfig: null, Mounts: null } as never)).toThrow('Invalid Docker inspection');
  });
});
