import { describe, expect, it } from 'vitest';
import { z } from 'zod';
import { EnvError, createEnv } from './env';

const server = { DATABASE_URL: z.url(), PORT: z.coerce.number().int().default(3000), DEBUG: z.stringbool().default(false), SECRET: z.string().min(8) };
const client = { NEXT_PUBLIC_SITE_URL: z.url() };
const ok = { DATABASE_URL: 'postgres://db/app', SECRET: 'abcdefgh', PORT: '8080', DEBUG: 'false' };

describe('createEnv', () => {
  it('サーバーでは両方を検証し、型を変換して返す', () => {
    const env = createEnv({ server, client, clientRuntimeEnv: { NEXT_PUBLIC_SITE_URL: 'https://example.com' }, runtimeEnv: ok, isServer: true });
    expect(env.PORT).toBe(8080);
    expect(env.DEBUG).toBe(false);
    expect(env.DATABASE_URL).toBe('postgres://db/app');
    expect(env.NEXT_PUBLIC_SITE_URL).toBe('https://example.com');
  });

  it('足りない名前と不正な名前を一覧にし、値は出さない', () => {
    let error: unknown;
    try {
      createEnv({ server, client, clientRuntimeEnv: { NEXT_PUBLIC_SITE_URL: undefined }, runtimeEnv: { SECRET: 'pw-123', PORT: 'abc', DATABASE_URL: '' }, isServer: true });
    } catch (e) {
      error = e;
    }
    expect(error).toBeInstanceOf(EnvError);
    const e = error as EnvError;
    expect(e.missing).toEqual(['DATABASE_URL', 'NEXT_PUBLIC_SITE_URL']); // 空文字は未設定扱い
    expect(e.invalid.map((i) => i.name).sort()).toEqual(['PORT', 'SECRET']);
    expect(e.message).toContain('DATABASE_URL: 未設定');
    expect(e.message).not.toContain('pw-123');
  });

  it('クライアントでは client だけ検証し、サーバー専用の値を読むと例外', () => {
    const env = createEnv({ server, client, clientRuntimeEnv: { NEXT_PUBLIC_SITE_URL: 'https://example.com' }, runtimeEnv: {}, isServer: false });
    expect(env.NEXT_PUBLIC_SITE_URL).toBe('https://example.com');
    expect(() => env.SECRET).toThrow(/サーバー専用の環境変数 SECRET/);
  });

  it('クライアントでは runtimeEnv（process.env）を読まない', () => {
    const env = createEnv({ server: {}, client: { NEXT_PUBLIC_A: z.string().optional() }, clientRuntimeEnv: { NEXT_PUBLIC_A: undefined }, runtimeEnv: { NEXT_PUBLIC_A: 'from-process' }, isServer: false });
    expect(env.NEXT_PUBLIC_A).toBeUndefined();
  });

  it('接頭辞の誤り・clientRuntimeEnv の書き漏れは設定の誤りとして拒む', () => {
    expect(() => createEnv({ server: { NEXT_PUBLIC_X: z.string() }, client: {}, clientRuntimeEnv: {}, runtimeEnv: {} })).toThrow(/NEXT_PUBLIC_X/);
    expect(() => createEnv({ server: {}, client: { API_URL: z.string() }, clientRuntimeEnv: { API_URL: 'x' }, runtimeEnv: {} })).toThrow(/NEXT_PUBLIC_ で始めて/);
    expect(() => createEnv({ server: {}, client: { NEXT_PUBLIC_A: z.string() }, clientRuntimeEnv: {} as { NEXT_PUBLIC_A: string }, runtimeEnv: {} })).toThrow(/clientRuntimeEnv/);
  });

  it('値は書き換えられない', () => {
    const env = createEnv({ server, client, clientRuntimeEnv: { NEXT_PUBLIC_SITE_URL: 'https://example.com' }, runtimeEnv: ok, isServer: true });
    expect(() => { (env as { PORT: number }).PORT = 1; }).toThrow();
  });

  it('skipValidation なら検証せずに値を通す', () => {
    const env = createEnv({ server, client, clientRuntimeEnv: { NEXT_PUBLIC_SITE_URL: undefined }, runtimeEnv: {}, isServer: true, skipValidation: true });
    expect(env.DATABASE_URL).toBeUndefined();
  });
});
