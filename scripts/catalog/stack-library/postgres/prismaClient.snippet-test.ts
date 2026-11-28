import { describe, it, expect, vi, afterEach } from 'vitest';
import { readFileSync } from 'node:fs';
import {
  createSingleton,
  isPrismaKnownError,
  isRecordNotFound,
  prismaErrorToHttp,
  resetSingleton,
  retryOnTransactionConflict,
  uniqueViolationTarget,
} from './prismaClient';

/** PrismaClientKnownRequestError と同じ形の偽物。 */
const prismaError = (code: string, meta?: Record<string, unknown>) =>
  Object.assign(new Error(`Prisma ${code}`), { name: 'PrismaClientKnownRequestError', code, meta, clientVersion: '7.0.0' });

afterEach(() => {
  resetSingleton('test-client');
});

describe('createSingleton', () => {
  it('開発時は 1 回だけ作り、ホットリロード後（モジュールの再評価）も同じものを返す', () => {
    const factory = vi.fn(() => ({ id: Math.random() }));
    const a = createSingleton('test-client', factory, { env: 'development' });
    const b = createSingleton('test-client', factory, { env: 'development' });
    expect(b).toBe(a);
    expect(factory).toHaveBeenCalledTimes(1);
  });
  it('本番で cacheInProduction: false なら保持しない', () => {
    const factory = vi.fn(() => ({}));
    createSingleton('test-client', factory, { env: 'production', cacheInProduction: false });
    createSingleton('test-client', factory, { env: 'production', cacheInProduction: false });
    expect(factory).toHaveBeenCalledTimes(2);
  });
  it('不正な key を拒否する', () => {
    expect(() => createSingleton('bad key!', () => 1)).toThrow();
  });
});

describe('エラーの判定', () => {
  it('Prisma の既知エラーだけを判定する', () => {
    expect(isPrismaKnownError(prismaError('P2002'))).toBe(true);
    expect(isPrismaKnownError(Object.assign(new Error('x'), { code: '23505' }))).toBe(false);
    expect(isPrismaKnownError(null)).toBe(false);
    expect(isRecordNotFound(prismaError('P2025'))).toBe(true);
  });
  it('P2002 の対象を meta.target と driver adapter の形の両方から読む', () => {
    expect(uniqueViolationTarget(prismaError('P2002', { target: ['organization_id', 'name'] }))).toEqual(['organization_id', 'name']);
    expect(uniqueViolationTarget(prismaError('P2002', { target: 'users_email_key' }))).toEqual(['users_email_key']);
    expect(
      uniqueViolationTarget(prismaError('P2002', { modelName: 'User', driverAdapterError: { cause: { kind: 'UniqueConstraintViolation', constraint: { fields: ['"email"'] } } } })),
    ).toEqual(['email']);
    expect(uniqueViolationTarget(prismaError('P2025'))).toEqual([]);
  });
  it('HTTP の応答の形に変換し、内部の情報を出さない', () => {
    expect(prismaErrorToHttp(prismaError('P2002', { target: ['email'] }))).toEqual({
      status: 409,
      body: { error: { code: 'conflict', message: 'すでに登録されています', fields: ['email'] } },
    });
    expect(prismaErrorToHttp(prismaError('P2025'))!.status).toBe(404);
    expect(prismaErrorToHttp(prismaError('P2003'))!.status).toBe(409);
    expect(prismaErrorToHttp(prismaError('P2024'))!.status).toBe(503);
    expect(prismaErrorToHttp(prismaError('P9999'))!.body.error.message).not.toContain('P9999');
    expect(prismaErrorToHttp(new Error('other'))).toBeNull();
  });
});

describe('retryOnTransactionConflict', () => {
  it('P2034 は再試行し、上限で諦める', async () => {
    const sleep = vi.fn(async () => {});
    let n = 0;
    await expect(retryOnTransactionConflict(async () => (++n < 3 ? Promise.reject(prismaError('P2034')) : 'ok'), { sleep })).resolves.toBe('ok');
    expect(sleep).toHaveBeenCalledTimes(2);
    const always = vi.fn(async () => Promise.reject(prismaError('P2034')));
    await expect(retryOnTransactionConflict(always, { maxAttempts: 2, sleep })).rejects.toMatchObject({ code: 'P2034' });
    expect(always).toHaveBeenCalledTimes(2);
  });
  it('他のエラーは再試行しない', async () => {
    const fn = vi.fn(async () => Promise.reject(prismaError('P2002')));
    await expect(retryOnTransactionConflict(fn)).rejects.toMatchObject({ code: 'P2002' });
    expect(fn).toHaveBeenCalledTimes(1);
  });
});

describe('schema.prisma', () => {
  const prisma = readFileSync(new URL('./schema.prisma', import.meta.url), 'utf8');
  it('Prisma 7 の形（prisma-client ジェネレーター・output あり・datasource に url なし）', () => {
    expect(prisma).toMatch(/provider\s*=\s*"prisma-client"\n/);
    expect(prisma).toMatch(/output\s*=\s*"/);
    const datasource = prisma.match(/datasource db \{([\s\S]*?)\}/)![1]!;
    expect(datasource).not.toMatch(/\burl\s*=/);
  });
  it('外部キーの onDelete・複合ユニーク・索引・@updatedAt・@db.Uuid を持つ', () => {
    expect(prisma.match(/onDelete: Cascade/g)).toHaveLength(3);
    expect(prisma).toContain('onDelete: SetNull');
    expect(prisma).toContain('@@unique([organizationId, userId]');
    expect(prisma).toContain('@@unique([organizationId, name]');
    expect(prisma).toContain('@@index([organizationId, status, createdAt(sort: Desc)]');
    expect(prisma.match(/@default\(now\(\)\) @updatedAt/g)).toHaveLength(4);
    expect(prisma.match(/@id @default\(dbgenerated\("gen_random_uuid\(\)"\)\) @db\.Uuid/g)).toHaveLength(4);
  });
});
