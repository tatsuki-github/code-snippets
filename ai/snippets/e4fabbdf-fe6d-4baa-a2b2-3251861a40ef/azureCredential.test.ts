import { ChainedTokenCredential, DefaultAzureCredential, ManagedIdentityCredential, WorkloadIdentityCredential, type TokenCredential } from '@azure/identity';
import { afterEach, describe, expect, it } from 'vitest';
import { AZURE_SCOPES, bearerHeader, createAzureCredential, getAccessToken, getAzureCredential, resetAzureCredentialForTests, selectAzureCredentialKind } from './azureCredential';

afterEach(() => resetAzureCredentialForTests());

describe('selectAzureCredentialKind', () => {
  it('Azure のホスト環境変数がなければローカル（DefaultAzureCredential）', () => {
    expect(selectAzureCredentialKind({}).kind).toBe('developer');
    expect(createAzureCredential({}).credential).toBeInstanceOf(DefaultAzureCredential);
  });
  it('App Service / Functions ではシステム割り当てマネージド ID', () => {
    const info = createAzureCredential({ WEBSITE_INSTANCE_ID: 'abc', IDENTITY_ENDPOINT: 'http://localhost:8081/msi/token' });
    expect(info.kind).toBe('managed-identity');
    expect(info.clientId).toBeUndefined();
    expect(info.credential).toBeInstanceOf(ManagedIdentityCredential);
  });
  it('AZURE_CLIENT_ID があればユーザー割り当て', () => {
    const info = createAzureCredential({ CONTAINER_APP_NAME: 'api', AZURE_CLIENT_ID: '00000000-0000-0000-0000-000000000001' });
    expect(info).toMatchObject({ kind: 'managed-identity', clientId: '00000000-0000-0000-0000-000000000001' });
  });
  it('AKS のワークロード ID を優先する', () => {
    const info = createAzureCredential({ AZURE_FEDERATED_TOKEN_FILE: '/var/run/secrets/token', AZURE_CLIENT_ID: 'c', AZURE_TENANT_ID: 't', IDENTITY_ENDPOINT: 'x' });
    expect(info.kind).toBe('workload-identity');
    expect(info.credential).toBeInstanceOf(WorkloadIdentityCredential);
  });
  it('AZURE_CREDENTIAL_KIND で明示でき、不正値は例外', () => {
    expect(createAzureCredential({ AZURE_CREDENTIAL_KIND: 'cli' }).credential).toBeInstanceOf(ChainedTokenCredential);
    expect(selectAzureCredentialKind({ AZURE_CREDENTIAL_KIND: 'developer', AZURE_CLIENT_ID: 'x' }).clientId).toBeUndefined();
    expect(() => selectAzureCredentialKind({ AZURE_CREDENTIAL_KIND: 'magic' })).toThrow(/AZURE_CREDENTIAL_KIND/);
  });
});

describe('共有インスタンスとトークン取得', () => {
  it('getAzureCredential は同じインスタンスを返す', () => {
    expect(getAzureCredential({})).toBe(getAzureCredential({ WEBSITE_INSTANCE_ID: 'ignored' }));
  });

  const fake = (token: string | null): TokenCredential & { calls: { scopes: string | string[]; tenantId?: string }[] } => {
    const calls: { scopes: string | string[]; tenantId?: string }[] = [];
    return { calls, getToken: async (scopes, o) => { calls.push({ scopes, tenantId: o?.tenantId }); return token === null ? null : { token, expiresOnTimestamp: Date.now() + 3600_000 }; } };
  };

  it('スコープを渡してトークンを取り、Bearer ヘッダーにする', async () => {
    const c = fake('tkn');
    expect(await bearerHeader(c, AZURE_SCOPES.storage)).toBe('Bearer tkn');
    expect(c.calls[0]).toEqual({ scopes: ['https://storage.azure.com/.default'], tenantId: undefined });
    await getAccessToken(c, AZURE_SCOPES.management, { tenantId: 'other' });
    expect(c.calls[1]!.tenantId).toBe('other');
  });
  it('スコープの形式違い・空・null トークンは例外', async () => {
    await expect(getAccessToken(fake('x'), 'storage')).rejects.toThrow(/スコープの形式/);
    await expect(getAccessToken(fake('x'), [])).rejects.toThrow(/1 つ以上/);
    await expect(getAccessToken(fake(null), AZURE_SCOPES.keyVault)).rejects.toThrow(/取得できませんでした/);
  });
  it('タイムアウトで中断する', async () => {
    const hang: TokenCredential = { getToken: (_s, o) => new Promise((_r, rej) => o?.abortSignal?.addEventListener('abort', () => rej(new Error('aborted')))) };
    await expect(getAccessToken(hang, AZURE_SCOPES.storage, { timeoutMs: 20 })).rejects.toThrow('aborted');
  });
});
