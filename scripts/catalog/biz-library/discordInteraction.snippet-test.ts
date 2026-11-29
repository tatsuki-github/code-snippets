import { generateKeyPairSync, sign } from 'node:crypto';
import { describe, expect, it } from 'vitest';
import { readDiscordInteraction } from './discordInteraction';

const { publicKey, privateKey } = generateKeyPairSync('ed25519');
const publicKeyHex = publicKey.export({ format: 'der', type: 'spki' }).subarray(-32).toString('hex');
const APP = '456';
const now = 1_800_000_000_000;
const ts = String(now / 1000);

function request(body: unknown, over: { ts?: string; sigOf?: Uint8Array; headers?: Record<string, string> } = {}) {
  const raw = new TextEncoder().encode(JSON.stringify(body));
  const stamp = over.ts ?? ts;
  const signature = sign(null, Buffer.concat([Buffer.from(stamp), over.sigOf ?? raw]), privateKey).toString('hex');
  return { raw, headers: new Headers({ 'x-signature-timestamp': stamp, 'x-signature-ed25519': signature, ...over.headers }) };
}
const read = (r: { raw: Uint8Array; headers: Headers }, extra = {}) => readDiscordInteraction(r.raw, r.headers, { publicKeyHex, applicationId: APP, now, ...extra });
const command = (over = {}) => ({ type: 2, id: '123', application_id: APP, data: { type: 1, name: 'status' }, member: { user: { id: '789' } }, guild_id: '111', ...over });

describe('discordInteraction', () => {
  it('署名が正しい PING には PONG（type 1）で応答する', async () => {
    expect(await read(request({ type: 1 }))).toEqual({ kind: 'ping', response: { type: 1 } });
  });
  it('チャット入力コマンドから、コマンド名・利用者・サーバーを取り出す', async () => {
    expect(await read(request(command()))).toEqual({ kind: 'command', id: '123', name: 'status', userId: '789', guildId: '111' });
  });
  it('DM（member が無く user のみ）でも読める。サーバー ID は無し', async () => {
    const r = await read(request(command({ member: undefined, user: { id: '55' }, guild_id: undefined })));
    expect(r).toMatchObject({ kind: 'command', userId: '55' });
    expect((r as { guildId?: string }).guildId).toBeUndefined();
  });
  it('本文が改ざんされていれば署名エラー', async () => {
    const good = request(command());
    const tampered = new TextEncoder().encode(JSON.stringify(command({ data: { type: 1, name: 'admin' } })));
    await expect(read({ raw: tampered, headers: good.headers })).rejects.toThrow('invalid Discord signature');
  });
  it('タイムスタンプが 5 分より古い・未来、署名ヘッダが無い・形式違いは拒否する', async () => {
    await expect(read(request({ type: 1 }, { ts: String(now / 1000 - 301) }))).rejects.toThrow('signature or timestamp');
    await expect(read(request({ type: 1 }, { ts: String(now / 1000 + 301) }))).rejects.toThrow('signature or timestamp');
    const r = request({ type: 1 });
    r.headers.delete('x-signature-ed25519');
    await expect(read(r)).rejects.toThrow('signature or timestamp');
    r.headers.set('x-signature-ed25519', 'abc');
    await expect(read(r)).rejects.toThrow('signature or timestamp');
  });
  it('別のアプリ宛て・公開鍵の形式違い・チャット入力以外のコマンドは拒否する', async () => {
    await expect(read(request(command({ application_id: '999' })))).rejects.toThrow('unexpected Discord application');
    await expect(read(request({ type: 1, application_id: '999' }))).rejects.toThrow('unexpected Discord application');
    await expect(read(request({ type: 1 }), { publicKeyHex: 'zz' })).rejects.toThrow(TypeError);
    await expect(read(request(command({ data: { type: 2, name: 'user-menu' } })))).rejects.toThrow(TypeError);
    await expect(read(request(command({ id: 'abc' })))).rejects.toThrow(TypeError);
  });
});
