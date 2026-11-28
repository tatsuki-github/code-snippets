// 使用例: Lambda で RDS の資格情報（Secrets Manager の JSON）を読む。IAM ロールに secretsmanager:GetSecretValue（KMS のカスタマー管理キーなら kms:Decrypt も）を付ける。
import { SecretCache, createSecretsManagerClient } from './awsSecretsManager';

// モジュールの読み込み時に作り、ウォームスタートで使い回す
const secrets = new SecretCache(createSecretsManagerClient(), { ttlMs: 5 * 60_000, staleIfError: true });
const secretId = process.env.DB_SECRET_ARN ?? 'prod/app/db';

type DbSecret = { username: string; password: string; host: string; port: number; dbname: string };

export async function connectDb(): Promise<void> {
  const db = await secrets.getJson<DbSecret>(secretId);
  try {
    console.log(`DB に接続: ${db.username}@${db.host}:${db.port}/${db.dbname}`); // password はログに出さない
    // await pg.connect({ user: db.username, password: db.password, ... })
  } catch (e) {
    // 認証エラーならローテーション直後の可能性があるので、取り直して 1 回だけやり直す
    secrets.invalidate(secretId);
    throw e;
  }
}

export const handler = async () => {
  await connectDb();
  const apiKey = await secrets.getField('prod/app/external-api', 'apiKey');
  return { ok: apiKey.length > 0 };
};
