import { createHmac } from 'node:crypto';
import { describe, expect, it, vi } from 'vitest';
import { acceptGrokHook } from './grokHookSignedIntake';

const keyBytes = Buffer.alloc(24, 7);
const SECRET = 'whsec_' + keyBytes.toString('base64');
const NOW = 1_800_000_000_000;
const TS = String(NOW / 1000);
const frame = (over: Record<string, unknown> = {}) => ({ request_id: 'req_1', tenant_id: 't1', type: 'prompt', messages: [], ...over });
function signed(body: unknown, over: { secret?: Buffer; id?: string; ts?: string } = {}) {
  const raw = new TextEncoder().encode(typeof body === 'string' ? body : JSON.stringify(body));
  const id = over.id ?? 'req_1', ts = over.ts ?? TS;
  const sig = createHmac('sha256', over.secret ?? keyBytes).update(`${id}.${ts}.`).update(raw).digest('base64');
  return { raw, headers: { id, timestamp: ts, signature: 'v1,' + sig } };
}

describe('grokHookSignedIntake', () => {
  it('署名が正しく、中身が妥当なフックを受け付け、テナントとリクエスト ID を返す（初回は重複でない）', async () => {
    const s = signed(frame());
    const claim = vi.fn(async () => true);
    expect(await acceptGrokHook(s.raw, s.headers, [SECRET], NOW, claim)).toEqual({ tenant: 't1', request: 'req_1', duplicate: false });
    expect(claim).toHaveBeenCalledWith('t1', 'req_1');
  });
  it('同じリクエストの再送は duplicate（先に処理済み）として返す', async () => {
    const s = signed(frame());
    expect((await acceptGrokHook(s.raw, s.headers, [SECRET], NOW, async () => false)).duplicate).toBe(true);
  });
  it('鍵の更新中は、古い鍵・新しい鍵のどちらで署名されていても受け付ける', async () => {
    const other = 'whsec_' + Buffer.alloc(24, 9).toString('base64');
    const s = signed(frame());
    expect((await acceptGrokHook(s.raw, s.headers, [other, SECRET], NOW, async () => true)).tenant).toBe('t1');
  });
  it('署名が合わない・改ざんされた本文・古い時刻（5 分超）は、受け付けず、記録もしない', async () => {
    const claim = vi.fn(async () => true);
    const s = signed(frame());
    await expect(acceptGrokHook(s.raw, s.headers, ['whsec_' + Buffer.alloc(24, 9).toString('base64')], NOW, claim)).rejects.toThrow('Invalid hook signature');
    await expect(acceptGrokHook(new TextEncoder().encode(JSON.stringify(frame({ tenant_id: 't2' }))), s.headers, [SECRET], NOW, claim)).rejects.toThrow('Invalid hook signature');
    const old = signed(frame(), { ts: String(NOW / 1000 - 301) });
    await expect(acceptGrokHook(old.raw, old.headers, [SECRET], NOW, claim)).rejects.toThrow('Invalid hook signature');
    await expect(acceptGrokHook(s.raw, s.headers, [], NOW, claim)).rejects.toThrow('Invalid hook signature');
    expect(claim).not.toHaveBeenCalled();
  });
  it('署名が正しくても、本文のリクエスト ID がヘッダーの ID と違う・テナントなし・未知の種類なら拒否する', async () => {
    const claim = vi.fn(async () => true);
    for (const body of [frame({ request_id: 'other' }), frame({ tenant_id: '' }), frame({ type: 'other' }), frame({ messages: 'x' })]) {
      const s = signed(body);
      await expect(acceptGrokHook(s.raw, s.headers, [SECRET], NOW, claim), JSON.stringify(body)).rejects.toThrow('Invalid signed hook frame');
    }
    expect(claim).not.toHaveBeenCalled();
  });
  it('1 MiB を超える本文は、署名の検証前に拒否する', async () => {
    const big = new Uint8Array(1024 * 1024 + 1);
    await expect(acceptGrokHook(big, { id: 'x', timestamp: TS, signature: 'v1,x' }, [SECRET], NOW, async () => true)).rejects.toThrow(RangeError);
  });
});
