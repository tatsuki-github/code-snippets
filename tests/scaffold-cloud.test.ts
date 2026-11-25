import { spawnSync } from 'node:child_process';
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { CatalogService } from '../backend/src/catalog/service';

// クラウド（AWS / Azure / Google Cloud）の Terraform モジュールの静的検査。
// 引数名の照合（公式プロバイダー文書）は scripts/catalog/terraform-doccheck.py（要ネットワーク）で行う。
const dir = join(__dirname, '../scripts/catalog/scaffold-library');
const files = readdirSync(dir).filter((f) => /^(aws|azure|gcp|cloudflare|vercel)-.*\.tf$/.test(f)).sort();
const read = (f: string) => readFileSync(join(dir, f), 'utf8');
const code = (f: string) => read(f).replace(/#[^\n]*/g, ''); // コメントを除いた本文
/** `resource "type" "name" { ... }` の本文（入れ子の括弧を数えて切り出す）。 */
const blocks = (f: string, type: string): Record<string, string> => {
  const src = code(f);
  const out: Record<string, string> = {};
  const re = new RegExp(`resource "${type}" "([^"]+)" \\{`, 'g');
  for (let m; (m = re.exec(src)); ) {
    let depth = 1, i = m.index + m[0].length;
    for (; i < src.length && depth > 0; i++) depth += src[i] === '{' ? 1 : src[i] === '}' ? -1 : 0;
    out[m[1]!] = src.slice(m.index, i);
  }
  return out;
};
const all = (type: string) => files.flatMap((f) => Object.entries(blocks(f, type)).map(([name, body]) => ({ f, name, body })));

describe('クラウドの Terraform モジュール', () => {
  it('AWS は 9（予算アラートを含む）、Azure・GCP は 8 種類ずつ、Cloudflare は 6、Vercel は 3 種類揃え、全てに使い方（example.md）がある', () => {
    for (const [c, n] of [['aws', 9], ['azure', 8], ['gcp', 8], ['cloudflare', 6], ['vercel', 3]] as const) expect(files.filter((f) => f.startsWith(`${c}-`)), c).toHaveLength(n);
    const md = readdirSync(dir);
    for (const f of files) expect(md, f).toContain(f.replace(/\.tf$/, '.example.md'));
  });

  it('Terraform とプロバイダーの版を固定し、括弧の対応が取れている', () => {
    for (const f of files) {
      const src = code(f);
      expect(src, f).toMatch(/required_version\s*=\s*">= 1\.\d+"/);
      for (const m of src.matchAll(/(\w+)\s*=\s*\{ source = "(?:hashicorp|cloudflare|vercel)\/(\w+)", version = "([^"]+)" \}/g)) expect(m[3], `${f} ${m[2]}`).toMatch(/^(~> \d+\.\d+|>= \d+\.\d+, < \d+\.\d+)$/);
      expect((src.match(/\{/g) ?? []).length, `${f} の括弧`).toBe((src.match(/\}/g) ?? []).length);
    }
  });

  it('HCL として読める（python-hcl2 がある環境のみ）', () => {
    const r = spawnSync('python3', ['-I', '-c', 'import hcl2,sys\nfor f in sys.argv[1:]: hcl2.load(open(f,encoding="utf8"))', ...files.map((f) => join(dir, f))], { encoding: 'utf8' });
    if (/No module named/.test(r.stderr)) return;
    expect(r.status, r.stderr).toBe(0);
  });

  it('秘密情報を書き込まない（パスワード・キーは生成するか、各クラウドの秘密情報管理に任せる）', () => {
    for (const f of files) {
      const src = code(f);
      expect(src, f).not.toMatch(/(password|secret|auth_token|access_key|client_secret)\w*\s*=\s*"[^"$]+"/i);
      expect(src, f).not.toMatch(/AKIA[0-9A-Z]{16}/);
    }
  });

  it('インターネットからの受信は ALB の 80/443 だけ（DB・キャッシュ・タスクは SG 参照のみ）', () => {
    for (const { f, name, body } of all('aws_vpc_security_group_ingress_rule')) {
      if (/0\.0\.0\.0\/0/.test(body)) expect(`${f}:${name}`).toMatch(/^aws-ecs-fargate\.tf:alb_https?$/);
      else expect(body, `${f}:${name}`).toMatch(/referenced_security_group_id/);
    }
    for (const { f, name, body } of all('google_compute_firewall')) expect(body, `${f}:${name}`).not.toMatch(/0\.0\.0\.0\/0/);
  });

  it('データベースは非公開・暗号化/TLS 必須・削除保護', () => {
    const rds = all('aws_db_instance')[0]!.body;
    expect(rds).toMatch(/publicly_accessible\s*=\s*false/); expect(rds).toMatch(/storage_encrypted\s*=\s*true/); expect(rds).toMatch(/deletion_protection\s*=\s*true/); expect(rds).toMatch(/manage_master_user_password\s*=\s*true/);
    expect(code('aws-rds-postgres.tf')).toMatch(/"rds\.force_ssl"[\s\S]*?value\s*=\s*"1"/);
    const az = all('azurerm_postgresql_flexible_server')[0]!.body;
    expect(az).toMatch(/public_network_access_enabled\s*=\s*false/); expect(az).toMatch(/prevent_destroy\s*=\s*true/);
    const sql = all('google_sql_database_instance')[0]!.body;
    expect(sql).toMatch(/ipv4_enabled\s*=\s*false/); expect(sql).toMatch(/ssl_mode\s*=\s*"ENCRYPTED_ONLY"/); expect(sql).toMatch(/deletion_protection\s*=\s*true/);
  });

  it('キャッシュ・キューは通信を暗号化し、キーや接続文字列での認証を避ける', () => {
    const ec = all('aws_elasticache_replication_group')[0]!.body;
    expect(ec).toMatch(/transit_encryption_enabled\s*=\s*true/); expect(ec).toMatch(/at_rest_encryption_enabled\s*=\s*true/);
    expect(all('google_redis_instance')[0]!.body).toMatch(/transit_encryption_mode\s*=\s*"SERVER_AUTHENTICATION"/);
    expect(all('azurerm_managed_redis')[0]!.body).toMatch(/access_keys_authentication_enabled\s*=\s*false/);
    expect(all('azurerm_servicebus_namespace')[0]!.body).toMatch(/local_auth_enabled\s*=\s*false/);
    for (const { f, name, body } of all('aws_sqs_queue')) expect(body, `${f}:${name}`).toMatch(/sqs_managed_sse_enabled\s*=\s*true/);
  });

  it('ストレージは公開しない（静的サイトの配信用を除く）・TLS 1.2 以上', () => {
    const pab = all('aws_s3_bucket_public_access_block')[0]!.body;
    for (const k of ['block_public_acls', 'block_public_policy', 'ignore_public_acls', 'restrict_public_buckets']) expect(pab).toMatch(new RegExp(`${k}\\s*=\\s*true`));
    for (const { f, name, body } of all('azurerm_storage_account')) {
      expect(body, `${f}:${name}`).toMatch(/allow_nested_items_to_be_public\s*=\s*false/); expect(body).toMatch(/min_tls_version\s*=\s*"TLS1_2"/);
    }
    for (const { f, name, body } of all('google_storage_bucket')) {
      expect(body, `${f}:${name}`).toMatch(/uniform_bucket_level_access\s*=\s*true/);
      if (f !== 'gcp-storage-cdn.tf') expect(body, `${f}:${name}`).toMatch(/public_access_prevention\s*=\s*"enforced"/);
    }
    // allUsers への公開は、静的サイトのバケットと、明示的に public = true にした Cloud Run / 関数だけ
    for (const f of files) for (const m of code(f).matchAll(/member\s*=\s*"allUsers"/g)) expect(f, m[0]).toMatch(/^gcp-(storage-cdn|cloud-run|cloud-functions)\.tf$/);
    for (const f of ['gcp-cloud-run.tf', 'gcp-cloud-functions.tf']) expect(code(f)).toMatch(/count\s*=\s*var\.public \? 1 : 0/);
  });

  it('GitHub Actions の OIDC 連携はリポジトリで信頼を絞る（ワイルドカードを許さない）', () => {
    const aws = code('aws-github-oidc.tf');
    expect(aws).toMatch(/test\s*=\s*"StringEquals"\s*\n\s*variable\s*=\s*"token\.actions\.githubusercontent\.com:sub"/);
    expect(aws).not.toMatch(/StringLike/);
    expect(code('azure-github-oidc.tf')).toMatch(/subject\s*=\s*"repo:\$\{var\.github_repository\}:/);
    expect(code('gcp-github-oidc.tf')).toMatch(/attribute_condition\s*=.*assertion\.repository == '\$\{var\.github_repository\}'/);
    for (const f of ['aws-github-oidc.tf', 'azure-github-oidc.tf', 'gcp-github-oidc.tf']) expect(code(f), f).toMatch(/regex\("\^\[A-Za-z0-9_\.-\]\+\/\[A-Za-z0-9_\.-\]\+\$"/);
  });

  it('Kubernetes の API は接続元を絞れ、ローカルの管理者アカウントを使わない', () => {
    expect(all('aws_eks_cluster')[0]!.body).toMatch(/endpoint_public_access\s*=\s*length\(var\.public_access_cidrs\) > 0/);
    const aks = all('azurerm_kubernetes_cluster')[0]!.body;
    expect(aks).toMatch(/local_account_disabled\s*=\s*true/); expect(aks).toMatch(/workload_identity_enabled\s*=\s*true/);
    const gke = all('google_container_cluster')[0]!.body;
    expect(gke).toMatch(/enable_private_nodes\s*=\s*true/); expect(gke).toMatch(/master_authorized_networks_config/);
  });

  it('Cloudflare: SSL は strict・TLS 1.2 以上・HTTPS 強制、トンネルの秘密は生成し、該当なしは 404', () => {
    const z = code('cloudflare-zone.tf');
    expect(z).toMatch(/ssl\s*=\s*"strict"/); expect(z).toMatch(/min_tls_version\s*=\s*"1\.2"/); expect(z).toMatch(/always_use_https\s*=\s*"on"/);
    expect(z).not.toMatch(/"flexible"/);
    const t = code('cloudflare-tunnel.tf');
    expect(t).toMatch(/tunnel_secret\s*=\s*random_id\.secret\.b64_std/); expect(t).toMatch(/service = "http_status:404"/);
    expect(t).toMatch(/output "tunnel_token" \{[\s\S]*?sensitive\s*=\s*true/);
  });

  it('Cloudflare Access は許可対象が空なら作らない・Cookie は HttpOnly', () => {
    const a = code('cloudflare-access.tf');
    expect(a).toMatch(/precondition \{[\s\S]*?length\(local\.include\) > 0/); expect(a).toMatch(/http_only_cookie_attribute\s*=\s*true/);
    expect(a).toMatch(/decision\s*=\s*"allow"/); expect(a).not.toMatch(/everyone/);
  });

  it('秘密の環境変数は sensitive / secret_text で渡し、変数も sensitive', () => {
    expect(code('vercel-project.tf')).toMatch(/for k, v in var\.secrets : \{ key = k, value = v, target = \["production", "preview"\], sensitive = true \}/);
    expect(code('vercel-project.tf')).toMatch(/variable "secrets" \{[\s\S]*?sensitive\s*=\s*true/);
    expect(code('cloudflare-pages.tf')).toMatch(/type = "secret_text"/);
    expect(code('cloudflare-pages.tf')).toMatch(/variable "secrets" \{[\s\S]*?sensitive\s*=\s*true/);
    expect(code('vercel-edge-config.tf')).toMatch(/key\s*=\s*"EDGE_CONFIG"[\s\S]*?sensitive\s*=\s*true/);
  });

  it('Vercel: プレビューを保護し、フォークの PR は承認制、ファイアウォールはレート制限と攻撃パスの遮断を持つ', () => {
    const p = code('vercel-project.tf');
    expect(p).toMatch(/vercel_authentication = \{/); expect(p).toMatch(/git_fork_protection\s*=\s*true/);
    const f = code('vercel-firewall.tf');
    expect(f).toMatch(/action = "rate_limit"/); expect(f).toMatch(/value = "\/\.env"/);
  });
});

describe('クラウドの構築の依頼が狙いの部品に当たる', async () => {
  const service = new CatalogService();
  const cases: [string, RegExp][] = [
    ['AWSでコンテナを動かしたい', /AWS コンテナ実行/],
    ['ECS Fargateの構築', /AWS コンテナ実行/],
    ['AWS Lambdaを作りたい', /AWS サーバーレス API/],
    ['S3とCloudFrontで静的サイト', /AWS 静的サイト配信/],
    ['AWSでPostgreSQLを作りたい', /AWS データベース/],
    ['EKSを構築したい', /AWS Kubernetes/],
    ['GitHub ActionsからAWSにデプロイ', /AWS × GitHub Actions/],
    ['AzureのVNetを作りたい', /Azure ネットワーク基盤/],
    ['Azure Container Appsの構築', /Azure コンテナ実行/],
    ['Azure Functionsを作りたい', /Azure サーバーレス/],
    ['AzureでPostgreSQLを作りたい', /Azure データベース/],
    ['AKSを構築したい', /Azure Kubernetes/],
    ['Azure Service Bus', /Azure メッセージング/],
    ['Cloud Runの構築', /GCP コンテナ実行/],
    ['Cloud SQLの構築', /GCP データベース/],
    ['GKEを構築したい', /GCP Kubernetes/],
    ['Pub/Subの構築', /GCP メッセージング/],
    ['GitHub ActionsからGCPにデプロイ', /GCP × GitHub Actions/],
    ['CloudflareのDNSを設定したい', /Cloudflare ゾーン/],
    ['CloudflareのWAFを設定したい', /Cloudflare WAF/],
    ['R2バケットを作りたい', /Cloudflare Workers の周辺リソース/],
    ['Cloudflare Pagesを構築したい', /Cloudflare Pages/],
    ['管理画面にログインをかけたい', /Cloudflare Zero Trust Access/],
    ['ポートを開けずにサーバーを公開', /Cloudflare Tunnel/],
    ['Vercelのプロジェクトを作りたい', /Vercel プロジェクト/],
    ['Vercelでレート制限', /Vercel ファイアウォール/],
    ['Vercel Edge Config', /Vercel Edge Config/],
  ];
  for (const [query, expected] of cases) {
    it(query, async () => {
      const top = (await service.search(query, { limit: 3 })).slice(0, 3).map((r) => r.title);
      expect(top.some((t) => expected.test(t)), `${query} → ${top.map((t) => t.slice(0, 24)).join(' | ')}`).toBe(true);
    });
  }
});
