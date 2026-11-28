import { SecretManagerServiceClient } from '@google-cloud/secret-manager';
import { createSecretCache, SecretNotFoundError } from './gcpSecretManager';

// ADC で認証する（実行サービスアカウントに roles/secretmanager.secretAccessor をシークレット単位で付与）。
// プロジェクト ID は GOOGLE_CLOUD_PROJECT、なければ ADC から決まる。
const client = new SecretManagerServiceClient();
const secrets = await createSecretCache({ client, ttlMs: 5 * 60_000 });

// 使う時に取得する（5 分キャッシュ。ローテーション後は最大 5 分で新しい版に切り替わる）
const apiKey = await secrets.getString('stripe-api-key');
console.log('API キーの長さ', apiKey.length); // 値そのものはログに出さない

// 版を固定する（ロールバック用など）
const { versionName } = await secrets.getWithVersion('db-config', '3');
console.log('使った版', versionName);
const dbConfig = await secrets.getJson<{ host: string; user: string }>('db-config', '3');
console.log('接続先', dbConfig.host);

try {
  await secrets.getString('does-not-exist');
} catch (e) {
  if (e instanceof SecretNotFoundError) console.log(e.message);
  else throw e;
}

// 外部 API が 401 を返したら、キャッシュを捨てて取り直す
secrets.invalidate('stripe-api-key');
await client.close();
