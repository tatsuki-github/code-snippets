import { describe, expect, it, vi } from 'vitest';
import { runEphemeralSandbox } from './microvmEphemeralJobLifecycle';

const command = { bin: '/usr/bin/tool', args: ['--x'], timeout: 5000 };
const session = (over: Record<string, unknown> = {}) => ({ runCommand: vi.fn(async () => ({ exitCode: 0 })), stop: vi.fn(async () => undefined), ...over });

describe('microvmEphemeralJobLifecycle', () => {
  it('使い捨て・ネットワーク遮断・1 vCPU のサンドボックスで実行し、成功したら結果を返して必ず停止する', async () => {
    const s = session();
    const create = vi.fn(async () => s);
    expect(await runEphemeralSandbox(create, command)).toEqual({ exitCode: 0 });
    expect(create).toHaveBeenCalledWith({ persistent: false, networkPolicy: 'deny-all', timeout: 5000, resources: { vcpus: 1 } });
    expect(s.runCommand).toHaveBeenCalledWith('/usr/bin/tool', ['--x']);
    expect(s.stop).toHaveBeenCalledTimes(1);
  });
  it('終了コードが 0 でなければ失敗にするが、停止は必ず行う', async () => {
    const s = session({ runCommand: vi.fn(async () => ({ exitCode: 3 })) });
    await expect(runEphemeralSandbox(async () => s, command)).rejects.toThrow('exited with code 3');
    expect(s.stop).toHaveBeenCalledTimes(1);
  });
  it('コマンドが例外を投げても停止する', async () => {
    const s = session({ runCommand: vi.fn(async () => { throw new Error('vm crashed'); }) });
    await expect(runEphemeralSandbox(async () => s, command)).rejects.toThrow('vm crashed');
    expect(s.stop).toHaveBeenCalledTimes(1);
  });
  it('成功したのに停止に失敗したら、停止の失敗を伝える（残留を見逃さない）', async () => {
    const s = session({ stop: vi.fn(async () => { throw new Error('stop failed'); }) });
    await expect(runEphemeralSandbox(async () => s, command)).rejects.toThrow('stop failed');
  });
  it('実行と停止の両方が失敗したら、両方の原因をまとめて返す', async () => {
    const s = session({ runCommand: vi.fn(async () => ({ exitCode: 1 })), stop: vi.fn(async () => { throw new Error('stop failed'); }) });
    const error = await runEphemeralSandbox(async () => s, command).catch((e) => e);
    expect(error).toBeInstanceOf(AggregateError);
    expect((error as AggregateError).errors.map((e: Error) => e.message)).toEqual([expect.stringContaining('exited with code 1'), 'stop failed']);
  });
  it('実行ファイルが絶対パスでない・時間が範囲外（1〜60 秒）なら、サンドボックスを作る前に拒否する', async () => {
    const create = vi.fn(async () => session());
    await expect(runEphemeralSandbox(create, { ...command, bin: 'tool' })).rejects.toThrow('Invalid sandbox command budget');
    await expect(runEphemeralSandbox(create, { ...command, timeout: 999 })).rejects.toThrow();
    await expect(runEphemeralSandbox(create, { ...command, timeout: 60_001 })).rejects.toThrow();
    expect(create).not.toHaveBeenCalled();
  });
});
