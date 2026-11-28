// 起動時に必要なシークレットをまとめて読み、以降はキャッシュから使う例。
import { DefaultAzureCredential } from '@azure/identity';
import { KeyVaultSecretCache, SecretNotFoundError, createSecretClient } from './azureKeyVaultSecrets';

const client = createSecretClient(process.env.KEY_VAULT_URL!, new DefaultAzureCredential()); // https://<vault>.vault.azure.net
const secrets = new KeyVaultSecretCache(client, { ttlMs: 10 * 60_000 });

// 起動時: 足りなければここで落とす（リクエストの途中で気づくより早い）
const { 'stripe-api-key': stripeKey, 'webhook-signing-secret': webhookSecret } = await secrets.getMany(['stripe-api-key', 'webhook-signing-secret'] as const);
void stripeKey; void webhookSecret; // 値はログに出さない

// 任意のシークレット（なければ機能を無効にする）
try {
  await secrets.get('feature-x-token');
} catch (e) {
  if (!(e instanceof SecretNotFoundError)) throw e;
  console.warn('feature-x-token がないので機能 X を無効にします');
}

// 外部 API が 401 を返した = ローテーションされた可能性 → 捨てて読み直す
secrets.invalidate('stripe-api-key');
