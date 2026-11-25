import { describe, expect, it } from 'vitest';
import { entropy, redactSecrets, scanDiff, scanSecrets } from './secretScan';

// 本物に見えるダミー。リポジトリの秘密検査に引っかからないよう、実行時に組み立てる
const rnd = (n: number, chars = 'abcdefghijkmnopqrstuvwxyzABCDEFGHJKLMNPQRSTUVWXYZ23456789') => Array.from({ length: n }, (_, i) => chars[(i * 7 + 3) % chars.length]).join('');
const K = {
  aws: 'AK' + 'IA' + 'Q3EGRT7XPLMN2VWZ',
  awsSecret: rnd(40, 'abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789/+'),
  gh: 'gh' + 'p_' + rnd(36),
  ghPat: 'github' + '_pat_' + rnd(82, 'abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789_'),
  slack: 'xo' + 'xb-' + '1234567890-0987654321-' + rnd(24),
  stripe: 'sk' + '_live_' + rnd(24),
  google: 'AI' + 'za' + rnd(35),
  anthropic: 'sk-' + 'ant-api03-' + rnd(93),
  sendgrid: 'SG' + '.' + rnd(22) + '.' + rnd(43),
  jwt: 'eyJ' + 'hbGciOiJIUzI1NiJ9.eyJ' + 'zdWIiOiIxMjM0NTY3ODkwIn0.' + rnd(43),
  pem: '-----BEGIN ' + 'PRIVATE KEY-----\nMIIEvQIBADANBgkqhkiG9w0BAQEFAASC\nAbCdEf==\n-----END ' + 'PRIVATE KEY-----',
};

describe('scanSecrets', () => {
  it('形の決まったキーを見つけ、値そのものは返さない', async () => {
    const text = [
      `AWS_ACCESS_KEY_ID=${K.aws}`,
      `aws_secret_access_key = ${K.awsSecret}`,
      `token: ${K.gh}`,
      `const pat = "${K.ghPat}";`,
      `SLACK=${K.slack}`,
      `stripe.key("${K.stripe}")`,
      `maps?key=${K.google}`,
      `ANTHROPIC_API_KEY=${K.anthropic}`,
      `sg: ${K.sendgrid}`,
      `Authorization: Bearer ${K.jwt}`,
      K.pem,
      'DATABASE_URL=postgres://app:S3cr3t-P4ss@db.internal:5432/app',
    ].join('\n');
    const f = await scanSecrets(text);
    expect(f.map((x) => x.rule)).toEqual([
      'aws-access-key',
      'aws-secret-key',
      'github-token',
      'github-token',
      'slack-token',
      'stripe-key',
      'google-api-key',
      'anthropic-key',
      'sendgrid-key',
      'jwt',
      'private-key',
      'url-password',
    ]);
    expect(f[0]).toMatchObject({ line: 1, column: 19, preview: 'AKIA…(20 文字)' });
    expect(f[0]!.fingerprint).toMatch(/^[0-9a-f]{64}$/);
    expect(JSON.stringify(f)).not.toContain(K.gh);
    expect(f.find((x) => x.rule === 'private-key')!.line).toBe(11);
  });
  it('秘密らしい設定値はエントロピーで判定し、ありふれた値・変数参照は外す', async () => {
    const t = [
      'password=changeme',
      'DB_PASSWORD=${DB_PASSWORD}',
      'secret: <your-secret>',
      'api_key = "xxxxxxxxxxxx"',
      'token=aaaaaaaaaaaaaaaa',
      'client_secret: "Zq8#mP2!vL9@xR4w"',
      'PASSWORD: "{{ vault.db }}"',
    ].join('\n');
    const f = await scanSecrets(t);
    expect(f.map((x) => [x.rule, x.line])).toEqual([['generic-secret', 6]]);
  });
  it('許可の印・既知の指紋で外す', async () => {
    const f = await scanSecrets(`key=${K.stripe} // secret-scan:allow テスト用`);
    expect(f).toEqual([]);
    const [first] = await scanSecrets(`x ${K.gh}`);
    expect(await scanSecrets(`y ${K.gh}`, { allowFingerprints: [first!.fingerprint.slice(0, 16)] })).toEqual([]);
    expect(await scanSecrets(`y ${K.gh}`, { allowFingerprints: [first!.fingerprint.slice(0, 8)] })).toHaveLength(1); // 短すぎる指紋は使わない
  });
  it('同じ場所を 2 つの規則で二重に数えない（具体的な規則を優先）', async () => {
    const f = await scanSecrets(`GITHUB_TOKEN=${K.gh}`);
    expect(f.map((x) => x.rule)).toEqual(['github-token']);
  });
  it('秘密の無い文は誤検知しない', async () => {
    const t =
      '注文番号 ORD-2026-000123 のお問い合わせ。パスワードの再設定は https://example.com/reset から。UUID 0190f3a8-5c2e-7a11-9b3e-2f6d8c1a4e70。git sha 1f3a9c0e7b2d4f6a8c0e2b4d6f8a0c2e4b6d8f0a';
    expect(await scanSecrets(t)).toEqual([]);
  });
  it('redactSecrets は伏せ字にする', async () => {
    const r = await redactSecrets(`ERROR request failed url=https://u:${'p@ss'.replace('@', 'X')}word1@api.test/x header Authorization: Bearer ${K.jwt}`);
    expect(r.text).toBe('ERROR request failed url=https://u:[url-password:伏せ字]@api.test/x header Authorization: Bearer [jwt:伏せ字]');
    expect(r.findings).toHaveLength(2);
    const custom = await redactSecrets(K.aws, { mask: (f) => `***${f.rule}***` });
    expect(custom.text).toBe('***aws-access-key***');
  });
  it('scanDiff は追加行だけを調べ、変更後の行番号を返す', async () => {
    const diff = [
      'diff --git a/.env b/.env',
      '--- a/.env',
      '+++ b/.env',
      '@@ -1,2 +1,3 @@',
      ' A=1',
      `-OLD=${K.stripe}`,
      `+NEW=${K.gh}`,
      ' B=2',
      '+C=3',
      'diff --git a/k.pem b/k.pem',
      '--- /dev/null',
      '+++ b/k.pem',
      '@@ -0,0 +1,4 @@',
      ...K.pem.split('\n').map((l) => '+' + l),
    ].join('\n');
    const f = await scanDiff(diff);
    expect(f.map((x) => [x.file, x.newLine, x.rule])).toEqual([
      ['.env', 2, 'github-token'],
      ['k.pem', 1, 'private-key'],
    ]);
  });
  it('entropy', () => {
    expect(entropy('aaaa')).toBe(0);
    expect(entropy('abcd')).toBe(2);
  });
});
