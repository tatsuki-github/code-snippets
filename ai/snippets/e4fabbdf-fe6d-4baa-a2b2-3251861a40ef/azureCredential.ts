/**
 * Azure の資格情報（@azure/identity）を 1 か所で作り、アプリ全体で使い回す。キー・接続文字列は使わない。
 * - Azure 上（App Service / Functions / Container Apps / VM）: ManagedIdentityCredential。AZURE_CLIENT_ID があればユーザー割り当て。
 * - AKS のワークロード ID（AZURE_FEDERATED_TOKEN_FILE あり）: WorkloadIdentityCredential。
 * - ローカル: DefaultAzureCredential（az login / azd auth login / VS Code など）。
 * - 明示指定: AZURE_CREDENTIAL_KIND=managed-identity | workload-identity | developer | cli
 *   （cli は ChainedTokenCredential(AzureCli → AzureDeveloperCli)。DefaultAzureCredential の探索を省いて速く・何を使うか明確にする）。
 * 本番で DefaultAzureCredential を使わない理由: 環境変数のサービスプリンシパルなど想定外の資格情報を拾う・失敗時の探索が遅い。
 */
import {
  AzureCliCredential,
  AzureDeveloperCliCredential,
  ChainedTokenCredential,
  DefaultAzureCredential,
  ManagedIdentityCredential,
  WorkloadIdentityCredential,
  type AccessToken,
  type TokenCredential,
} from '@azure/identity';

export type AzureCredentialKind = 'managed-identity' | 'workload-identity' | 'developer' | 'cli';

export interface AzureCredentialInfo {
  credential: TokenCredential;
  kind: AzureCredentialKind;
  /** ユーザー割り当てマネージド ID / ワークロード ID のクライアント ID（システム割り当て・ローカルは undefined）。 */
  clientId?: string;
  /** なぜその種類を選んだか（起動ログ用。秘密は含まない）。 */
  reason: string;
}

/** よく使うトークンのスコープ（リソース + '/.default'）。SDK クライアントは自分でスコープを決めるので、生の REST や DB のトークン認証で使う。 */
export const AZURE_SCOPES = {
  management: 'https://management.azure.com/.default',
  storage: 'https://storage.azure.com/.default',
  keyVault: 'https://vault.azure.net/.default',
  serviceBus: 'https://servicebus.azure.net/.default',
  cognitiveServices: 'https://cognitiveservices.azure.com/.default',
  /** Azure SQL Database（tedious / mssql の azure-active-directory-access-token）。 */
  sqlDatabase: 'https://database.windows.net/.default',
  /** Azure Database for PostgreSQL / MySQL フレキシブル サーバー（パスワードの代わりにトークンを渡す）。 */
  ossRdbms: 'https://ossrdbms-aad.database.windows.net/.default',
  graph: 'https://graph.microsoft.com/.default',
} as const;

/** Azure のホスティング環境で必ず入る環境変数（どれかがあれば Azure 上とみなす）。 */
const AZURE_HOST_MARKERS = ['IDENTITY_ENDPOINT', 'MSI_ENDPOINT', 'WEBSITE_INSTANCE_ID', 'CONTAINER_APP_NAME'] as const;

/** 環境変数から資格情報の種類を選ぶ（純粋関数。テストしやすいよう資格情報の生成とは分ける）。 */
export function selectAzureCredentialKind(env: NodeJS.ProcessEnv = process.env): { kind: AzureCredentialKind; clientId?: string; reason: string } {
  const clientId = env.AZURE_CLIENT_ID?.trim() || undefined;
  const forced = env.AZURE_CREDENTIAL_KIND?.trim();
  if (forced) {
    if (!['managed-identity', 'workload-identity', 'developer', 'cli'].includes(forced)) {
      throw new Error(`AZURE_CREDENTIAL_KIND が不正です: ${forced}（managed-identity / workload-identity / developer / cli）`);
    }
    const kind = forced as AzureCredentialKind;
    return { kind, clientId: kind === 'managed-identity' || kind === 'workload-identity' ? clientId : undefined, reason: 'AZURE_CREDENTIAL_KIND で指定' };
  }
  if (env.AZURE_FEDERATED_TOKEN_FILE) return { kind: 'workload-identity', clientId, reason: 'AZURE_FEDERATED_TOKEN_FILE あり（AKS ワークロード ID）' };
  const marker = AZURE_HOST_MARKERS.find((k) => env[k]);
  if (marker) return { kind: 'managed-identity', clientId, reason: `${marker} あり（Azure 上）` };
  return { kind: 'developer', reason: 'Azure のホスティング環境変数なし（ローカル開発）' };
}

/** 種類に応じて資格情報を作る。ネットワークにはまだ出ない（最初の getToken で取得する）。 */
export function createAzureCredential(env: NodeJS.ProcessEnv = process.env): AzureCredentialInfo {
  const { kind, clientId, reason } = selectAzureCredentialKind(env);
  switch (kind) {
    case 'managed-identity':
      // clientId なし = システム割り当て。ユーザー割り当てを複数付けたリソースでは clientId が必須（どれを使うか決まらないため）。
      return { kind, clientId, reason, credential: clientId ? new ManagedIdentityCredential({ clientId }) : new ManagedIdentityCredential() };
    case 'workload-identity':
      // AKS の Webhook が入れる AZURE_TENANT_ID / AZURE_CLIENT_ID / AZURE_FEDERATED_TOKEN_FILE を渡す（env 引数を尊重するため明示）。
      return {
        kind, clientId, reason,
        credential: new WorkloadIdentityCredential({ tenantId: env.AZURE_TENANT_ID, clientId, tokenFilePath: env.AZURE_FEDERATED_TOKEN_FILE }),
      };
    case 'cli':
      return { kind, reason, credential: new ChainedTokenCredential(new AzureCliCredential(), new AzureDeveloperCliCredential()) };
    case 'developer':
      return { kind, reason, credential: new DefaultAzureCredential() };
  }
}

let shared: AzureCredentialInfo | undefined;

/**
 * アプリ全体で 1 つの資格情報を使い回す。資格情報ごとにトークンキャッシュがあるので、
 * クライアントを作るたびに new すると IMDS / Entra への要求が増え、スロットリング（429）の原因になる。
 */
export function getAzureCredential(env: NodeJS.ProcessEnv = process.env): TokenCredential {
  shared ??= createAzureCredential(env);
  return shared.credential;
}

/** 起動ログ用に、使っている資格情報の種類と理由を返す（初回呼び出しで作る）。 */
export function describeAzureCredential(env: NodeJS.ProcessEnv = process.env): Omit<AzureCredentialInfo, 'credential'> {
  shared ??= createAzureCredential(env);
  const { credential: _omit, ...rest } = shared;
  return rest;
}

/** テスト用: 共有インスタンスを捨てる。 */
export function resetAzureCredentialForTests(): void {
  shared = undefined;
}

export interface GetAccessTokenOptions {
  /** 既定 15 秒。IMDS が応答しない環境（ローカルで managed-identity を強制した等）で固まらないようにする。 */
  timeoutMs?: number;
  abortSignal?: AbortSignal;
  /** マルチテナントのアプリで別テナントのトークンが要るとき。 */
  tenantId?: string;
}

/**
 * スコープを指定してアクセストークンを取る（生の REST / DB 接続用）。トークンの値はログに出さないこと。
 * 期限前の再取得は資格情報側のキャッシュが行うので、呼び出し側でトークンを保存しない（毎回これを呼ぶ）。
 */
export async function getAccessToken(credential: TokenCredential, scopes: string | string[], o: GetAccessTokenOptions = {}): Promise<AccessToken> {
  const list = Array.isArray(scopes) ? scopes : [scopes];
  if (list.length === 0) throw new Error('スコープを 1 つ以上指定してください');
  for (const s of list) {
    if (!/^(https?:\/\/|api:\/\/)[^\s]+\/\.default$/.test(s) && !/^[a-z0-9-]+:\/\/[^\s]+\/[\w.]+$/i.test(s)) {
      throw new Error(`スコープの形式が不正です（例: https://storage.azure.com/.default）: ${s}`);
    }
  }
  const timeout = AbortSignal.timeout(o.timeoutMs ?? 15_000);
  const abortSignal = o.abortSignal ? AbortSignal.any([o.abortSignal, timeout]) : timeout;
  const token = await credential.getToken(list, { abortSignal, tenantId: o.tenantId });
  if (!token) throw new Error(`アクセストークンを取得できませんでした（スコープ: ${list.join(' ')}）`);
  return token;
}

/** 'Bearer …' ヘッダー値を返す（fetch で Azure の REST API を呼ぶとき用）。 */
export async function bearerHeader(credential: TokenCredential, scope: string, o?: GetAccessTokenOptions): Promise<string> {
  return `Bearer ${(await getAccessToken(credential, scope, o)).token}`;
}
