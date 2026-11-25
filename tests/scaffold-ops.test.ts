import { execFileSync, spawnSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { transformSync } from 'esbuild';
import { describe, expect, it } from 'vitest';

// 運用・配備の設定ファイル（Kubernetes・nginx・systemd・監視・CI の検査・サーバーの初期設定・負荷試験）の静的検査
const dir = join(__dirname, '../scripts/catalog/scaffold-library');
const read = (f: string) => readFileSync(join(dir, f), 'utf8');
const python = spawnSync('python3', ['-c', 'import yaml']).status === 0;
const yamlDocs = (f: string): any[] => JSON.parse(execFileSync('python3', ['-c', 'import sys,json,yaml;print(json.dumps([d for d in yaml.safe_load_all(open(sys.argv[1])) if d is not None]))', join(dir, f)], { encoding: 'utf8' }));
const yaml1 = (f: string): any => yamlDocs(f)[0];
const has = (cmd: string, args = ['version']) => !spawnSync(cmd, args, { encoding: 'utf8' }).error;
const d = python ? describe : describe.skip;

const FILES = ['k8s-app.yaml', 'k8s-cronjob.yaml', 'kustomization.yaml', 'argocd-application.yaml', 'nginx.conf', 'app.service', 'pg-backup.sh', 'terraform-state-backend.tf', 'aws-budget-alerts.tf', 'prometheus-alerts.yml', 'otel-collector.yaml', 'pre-commit-config.yaml', 'renovate.json', 'security-scan.yml', 'cloud-init.yaml', 'devcontainer.json', 'k6-load-test.js'];

describe('運用の設定ファイル: 共通', () => {
  it('すべてに使い方（example.md）があり、秘密情報を書き込んでいない', () => {
    for (const f of FILES) {
      const md = f.replace(/\.(ya?ml|conf|service|sh|tf|json|js)$/, '.example.md').replace(/^pre-commit-config\.example/, 'pre-commit-config.example');
      expect(() => read(md), md).not.toThrow();
      const src = read(f);
      expect(src, f).not.toMatch(/-----BEGIN [A-Z ]*PRIVATE KEY-----/);
      expect(src, f).not.toMatch(/AKIA[0-9A-Z]{16}|ghp_[A-Za-z0-9]{36}|xox[bp]-[A-Za-z0-9-]{10,}/);
      expect(src, f).not.toMatch(/(password|secret|token)\s*[:=]\s*["']?[A-Za-z0-9+/]{16,}/i);
    }
  });
});

d('Kubernetes', () => {
  const docs = yamlDocs('k8s-app.yaml');
  const byKind = (k: string) => docs.find((x) => x.kind === k);
  it('Deployment・Service・HPA・PDB・NetworkPolicy・Ingress・ServiceAccount が揃い、ラベルの選択が一致する', () => {
    expect(docs.map((x) => x.kind).sort()).toEqual(['Deployment', 'HorizontalPodAutoscaler', 'Ingress', 'NetworkPolicy', 'PodDisruptionBudget', 'Service', 'ServiceAccount']);
    const dep = byKind('Deployment');
    const podLabels = dep.spec.template.metadata.labels;
    for (const [k, v] of Object.entries(dep.spec.selector.matchLabels)) expect(podLabels[k]).toBe(v);
    for (const [k, v] of Object.entries(byKind('Service').spec.selector)) expect(podLabels[k]).toBe(v);
    expect(byKind('HorizontalPodAutoscaler').spec.minReplicas).toBeGreaterThanOrEqual(2);
    expect(byKind('HorizontalPodAutoscaler').spec.scaleTargetRef.name).toBe(dep.metadata.name);
    expect(byKind('PodDisruptionBudget').spec.maxUnavailable).toBe(1);
    expect(dep.spec.strategy.rollingUpdate.maxUnavailable).toBe(0);
  });
  it('Pod は非 root・特権の昇格なし・ケーパビリティなし・読み取り専用・seccomp・トークンを載せない・資源の指定・プローブ・ダイジェスト固定', () => {
    const cronPod = yaml1('k8s-cronjob.yaml').spec.jobTemplate.spec.template.spec;
    for (const pod of [byKind('Deployment').spec.template.spec, cronPod]) {
      expect(pod.securityContext.runAsNonRoot).toBe(true);
      expect(pod.securityContext.seccompProfile.type).toBe('RuntimeDefault');
      expect(pod.automountServiceAccountToken).toBe(false);
      for (const c of pod.containers) {
        expect(c.securityContext).toMatchObject({ allowPrivilegeEscalation: false, readOnlyRootFilesystem: true, capabilities: { drop: ['ALL'] } });
        expect(c.resources.requests.memory).toBeTruthy();
        expect(c.resources.limits.memory).toBeTruthy();
        expect(c.resources.limits.cpu, 'CPU の limits は付けない').toBeUndefined();
        expect(c.image).toMatch(/@sha256:[0-9a-f]{64}$/);
      }
    }
    const c = byKind('Deployment').spec.template.spec.containers[0];
    for (const p of ['startupProbe', 'livenessProbe', 'readinessProbe']) expect(c[p], p).toBeTruthy();
    expect(c.readinessProbe.httpGet.path).not.toBe(c.livenessProbe.httpGet.path);
  });
  it('NetworkPolicy は受信と送信の両方を制限し、Ingress は TLS', () => {
    const np = byKind('NetworkPolicy');
    expect(np.spec.policyTypes).toEqual(['Ingress', 'Egress']);
    const external = np.spec.egress.find((e: any) => e.to.some((t: any) => t.ipBlock));
    expect(external.to[0].ipBlock.except).toEqual(expect.arrayContaining(['10.0.0.0/8', '169.254.0.0/16']));
    expect(external.ports).toEqual([{ port: 443, protocol: 'TCP' }]);
    expect(byKind('Ingress').spec.tls[0].hosts).toEqual(byKind('Ingress').spec.rules.map((r: any) => r.host));
  });
  it('CronJob は重複実行しない・時間の上限・再試行の上限・自動削除・時刻は日本時間', () => {
    const cj = yaml1('k8s-cronjob.yaml');
    expect(cj.spec).toMatchObject({ concurrencyPolicy: 'Forbid', timeZone: 'Asia/Tokyo' });
    expect(cj.spec.jobTemplate.spec).toMatchObject({ backoffLimit: 2, activeDeadlineSeconds: 3600, ttlSecondsAfterFinished: 86400 });
  });
  it.skipIf(!has('kubectl', ['version', '--client']))('kustomize で組み立てられ、設定のハッシュ付きの名前が Deployment の参照にも反映される', () => {
    const out = execFileSync('kubectl', ['kustomize', dir], { encoding: 'utf8' });
    const cm = /name: (app-config-[a-z0-9]{10})/.exec(out);
    expect(cm).not.toBeNull();
    expect(out).toContain(`configMapRef:\n            name: ${cm![1]}`);
    expect(out).toContain('app.kubernetes.io/part-of: shop');
    expect(out).toContain('namespace: shop');
  });
  it('Argo CD は自動同期（削除・自己修復）・空の同期を止める・プロジェクトでリポジトリと名前空間を絞る', () => {
    const [app, project] = yamlDocs('argocd-application.yaml');
    expect(app.spec.syncPolicy.automated).toEqual({ prune: true, selfHeal: true, allowEmpty: false });
    expect(app.spec.project).toBe(project.metadata.name);
    expect(project.spec.sourceRepos).not.toContain('*');
    expect(project.spec.destinations.every((x: any) => x.namespace !== '*')).toBe(true);
    expect(project.spec.sourceRepos).toContain(app.spec.source.repoURL);
  });
});

describe('nginx・systemd・バックアップ', () => {
  const nginx = read('nginx.conf').replace(/^\s*#.*$/gm, '');
  /** location ... { ... } の本文 */
  const locations = () => {
    const out: string[] = [];
    for (let m, re = /location [^{]+\{/g; (m = re.exec(nginx)); ) {
      let depth = 1, i = m.index + m[0].length;
      for (; depth > 0 && i < nginx.length; i++) depth += nginx[i] === '{' ? 1 : nginx[i] === '}' ? -1 : 0;
      out.push(nginx.slice(m.index, i));
    }
    return out;
  };
  it('nginx: TLS 1.2 / 1.3 だけ・版を隠す・HSTS・隠しファイルを返さない・ログインのレート制限・括弧の対応', () => {
    expect(nginx).toMatch(/ssl_protocols TLSv1\.2 TLSv1\.3;/);
    expect(nginx).not.toMatch(/TLSv1(\.1)? /);
    expect(nginx).toMatch(/server_tokens off;/);
    expect(nginx).toMatch(/return 301 https:\/\//);
    expect(nginx).toMatch(/location ~ \/\\\.\(\?!well-known\)/);
    expect(locations().find((l) => l.includes('/api/auth/login'))).toMatch(/limit_req zone=login/);
    expect((nginx.match(/\{/g) ?? []).length).toBe((nginx.match(/\}/g) ?? []).length);
  });
  it('nginx: add_header を書いた location では HSTS も書き直している（add_header は外側から引き継がれないため）', () => {
    for (const l of locations()) if (/add_header/.test(l)) expect(l, l.split('\n')[0]).toContain('Strict-Transport-Security');
  });
  it('systemd: 一般ユーザー・保護の設定・再起動の方針', () => {
    const src = read('app.service');
    const kv = new Map(src.split('\n').filter((l) => /^\w+=/.test(l)).map((l) => [l.slice(0, l.indexOf('=')), l.slice(l.indexOf('=') + 1)]));
    expect(kv.get('User')).toBe('app');
    for (const [k, v] of [['NoNewPrivileges', 'true'], ['ProtectSystem', 'strict'], ['ProtectHome', 'true'], ['PrivateTmp', 'true'], ['Restart', 'on-failure'], ['CapabilityBoundingSet', '']]) expect(kv.get(k), k).toBe(v);
    expect(src.match(/^\[(Unit|Service|Install)\]$/gm)).toEqual(['[Unit]', '[Service]', '[Install]']);
  });
  it.skipIf(!has('bash', ['--version']))('pg-backup.sh: 構文・安全な設定・入力の検査（DB に触る前に止まる）', () => {
    const f = join(dir, 'pg-backup.sh');
    expect(spawnSync('bash', ['-n', f]).status).toBe(0);
    const src = read('pg-backup.sh');
    for (const s of ['set -Eeuo pipefail', 'umask 077', 'flock -n', 'pg_restore --list', 'trap cleanup EXIT', 'sha256sum']) expect(src).toContain(s);
    expect(src).not.toMatch(/PGPASSWORD=/);
    const tmp = mkdtempSync(join(tmpdir(), 'pgb-'));
    try {
      const run = (env: Record<string, string>) => spawnSync('bash', [f], { env: { PATH: process.env.PATH!, WORK_DIR: tmp, LOCK_FILE: join(tmp, 'lock'), ...env }, encoding: 'utf8' });
      expect(run({}).stderr).toMatch(/PGDATABASE を指定/);
      expect(run({ PGDATABASE: 'shop' }).stderr).toMatch(/BACKUP_BUCKET を指定/);
      expect(run({ PGDATABASE: 'shop', BACKUP_BUCKET: 's3://ok-bucket/db', RETENTION_DAYS: '0' })).toMatchObject({ status: 2 });
      expect(run({ PGDATABASE: 'shop', BACKUP_BUCKET: 's3://bad bucket; rm -rf /' })).toMatchObject({ status: 2 });
    } finally {
      rmSync(tmp, { recursive: true, force: true });
    }
  });
});

describe('Terraform（state の置き場・費用の見張り）', () => {
  const tf = (f: string) => read(f).replace(/#[^\n]*/g, '');
  it.skipIf(!has('terraform'))('terraform fmt に従っている', () => {
    const r = spawnSync('terraform', ['fmt', '-check', '-diff', join(dir, 'terraform-state-backend.tf'), join(dir, 'aws-budget-alerts.tf')], { encoding: 'utf8' });
    expect(r.status, r.stdout).toBe(0);
  });
  it('state: S3 のネイティブロック・バージョニング・KMS・公開の遮断・TLS 以外の拒否・削除防止', () => {
    const s = tf('terraform-state-backend.tf');
    expect(s).toMatch(/required_version = ">= 1\.10"/); // use_lockfile は 1.10 から
    expect(s).toMatch(/use_lockfile = true/);
    expect(s).toMatch(/prevent_destroy = true/);
    expect(s).toMatch(/status = "Enabled"/);
    expect(s).toMatch(/sse_algorithm\s+= "aws:kms"/);
    for (const k of ['block_public_acls', 'block_public_policy', 'ignore_public_acls', 'restrict_public_buckets']) expect(s).toMatch(new RegExp(`${k}\\s+= true`));
    expect(s).toMatch(/aws:SecureTransport[\s\S]*values\s+= \["false"\]/);
    expect(s).not.toMatch(/dynamodb/i);
    expect((s.match(/\{/g) ?? []).length).toBe((s.match(/\}/g) ?? []).length);
  });
  it('予算: 実績 80% / 100% と予測 100% の通知・異常検知・SNS は暗号化して Budgets だけが送れる', () => {
    const s = tf('aws-budget-alerts.tf');
    expect(s).toMatch(/type = "ACTUAL", threshold = 80/);
    expect(s).toMatch(/type = "ACTUAL", threshold = 100/);
    expect(s).toMatch(/type = "FORECASTED", threshold = 100/);
    expect(s).toMatch(/resource "aws_ce_anomaly_subscription"/);
    expect(s).toMatch(/kms_master_key_id = "alias\/aws\/sns"/);
    expect(s).toMatch(/identifiers = \["budgets\.amazonaws\.com", "costalerts\.amazonaws\.com"\]/);
    expect((s.match(/\{/g) ?? []).length).toBe((s.match(/\}/g) ?? []).length);
  });
});

d('監視（Prometheus・OpenTelemetry Collector）', () => {
  it('Prometheus: 記録ルールの命名・すべてのアラートに重要度と要約・式の括弧の対応・バーンレートの組み合わせ', () => {
    const doc = yaml1('prometheus-alerts.yml');
    const rules = doc.groups.flatMap((g: any) => g.rules);
    for (const r of rules) {
      expect((r.expr.match(/\(/g) ?? []).length, r.alert ?? r.record).toBe((r.expr.match(/\)/g) ?? []).length);
      if (r.record) expect(r.record).toMatch(/^[a-z_]+:[a-z_]+:[a-z0-9_]+$/);
      else {
        expect(['page', 'ticket']).toContain(r.labels.severity);
        expect(r.annotations.summary).toBeTruthy();
      }
    }
    const fast = rules.find((r: any) => r.alert === 'ErrorBudgetBurnFast');
    expect(fast.expr).toMatch(/ratio_rate1h[\s\S]*and[\s\S]*ratio_rate5m/);
    expect(new Set(rules.filter((r: any) => r.alert).map((r: any) => r.alert)).size).toBe(rules.filter((r: any) => r.alert).length);
  });
  it('OTel Collector: パイプラインが定義済みの部品だけを使い、memory_limiter が先頭・batch が最後・認証は環境変数', () => {
    const c = yaml1('otel-collector.yaml');
    for (const [name, p] of Object.entries<any>(c.service.pipelines)) {
      for (const r of p.receivers) expect(c.receivers, `${name}: ${r}`).toHaveProperty([r]);
      for (const x of p.processors) expect(Object.keys(c.processors), `${name}: ${x}`).toContain(x);
      for (const e of p.exporters) expect(Object.keys(c.exporters), `${name}: ${e}`).toContain(e);
      expect(p.processors[0]).toBe('memory_limiter');
      expect(p.processors[p.processors.length - 1]).toBe('batch');
    }
    expect(c.exporters.otlphttp.headers.authorization).toBe('${env:OTLP_AUTH_HEADER}');
    const deleted = c.processors['attributes/scrub'].actions.filter((a: any) => a.action === 'delete').map((a: any) => a.key);
    expect(deleted).toEqual(expect.arrayContaining(['http.request.header.authorization', 'http.request.header.cookie']));
    expect(c.service.pipelines.traces.processors.indexOf('attributes/scrub')).toBeLessThan(c.service.pipelines.traces.processors.indexOf('tail_sampling'));
  });
});

d('開発と CI（pre-commit・Renovate・セキュリティ検査・devcontainer）', () => {
  it('pre-commit: 版を固定し、秘密情報の検出がある', () => {
    const c = yaml1('pre-commit-config.yaml');
    for (const r of c.repos) if (r.repo !== 'local') expect(r.rev, r.repo).toMatch(/^v\d+\.\d+/);
    const ids = c.repos.flatMap((r: any) => r.hooks.map((h: any) => h.id));
    for (const id of ['gitleaks', 'detect-private-key', 'check-added-large-files', 'forbid-env-files']) expect(ids).toContain(id);
  });
  it('Renovate: 自動マージは開発用の非メジャーだけ・脆弱性はすぐ・公開直後の版を待つ・Actions はハッシュで固定', () => {
    const c = JSON.parse(read('renovate.json'));
    expect(c.extends).toEqual(expect.arrayContaining(['config:recommended', 'helpers:pinGitHubActionDigests']));
    expect(c.vulnerabilityAlerts.enabled).toBe(true);
    expect(c.minimumReleaseAge).toBe('3 days');
    for (const r of c.packageRules.filter((r: any) => r.automerge)) {
      expect(r.matchDepTypes).toEqual(['devDependencies']);
      expect(r.matchUpdateTypes).not.toContain('major');
    }
  });
  it('セキュリティ検査: 権限は最小で、SARIF を送るジョブだけ security-events に書ける・タイムアウト・版の固定・外部 PR の権限を使わない', () => {
    const w = yaml1('security-scan.yml');
    expect(w.permissions).toEqual({ contents: 'read' });
    expect(JSON.stringify(w.on ?? w.true)).not.toContain('pull_request_target');
    for (const [name, job] of Object.entries<any>(w.jobs)) {
      expect(job['timeout-minutes'], name).toBeGreaterThan(0);
      const uploads = job.steps.some((s: any) => s.uses?.startsWith('github/codeql-action/'));
      expect(job.permissions['security-events'] === 'write', name).toBe(uploads);
      for (const s of job.steps) if (s.uses) expect(s.uses).toMatch(/@v?\d+(\.\d+)*$|@[0-9a-f]{40}$/);
    }
    const gl = w.jobs.gitleaks.steps.find((s: any) => s.uses?.startsWith('actions/checkout'));
    expect(gl.with['fetch-depth']).toBe(0);
    const image = w.jobs['trivy-image'].steps.find((s: any) => s.uses?.startsWith('aquasecurity/trivy-action'));
    expect(image.with['exit-code']).toBe('1');
  });
  it('devcontainer: JSON・root でない・秘密を持たない', () => {
    const c = JSON.parse(read('devcontainer.json'));
    expect(c.remoteUser).not.toBe('root');
    expect(JSON.stringify(c.containerEnv)).not.toMatch(/KEY|TOKEN|SECRET|PASSWORD/i);
  });
});

d('サーバーの初期設定（cloud-init）', () => {
  it('#cloud-config で始まり、root とパスワードのログインを禁止し、鍵だけのユーザー・ファイアウォール・自動更新', () => {
    const src = read('cloud-init.yaml');
    expect(src.startsWith('#cloud-config\n')).toBe(true);
    const c = yaml1('cloud-init.yaml');
    expect(c).toMatchObject({ disable_root: true, ssh_pwauth: false });
    expect(c.users[0]).toMatchObject({ lock_passwd: true });
    expect(c.users[0].ssh_authorized_keys[0]).toMatch(/^ssh-ed25519 /);
    const sshd = c.write_files.find((f: any) => f.path.startsWith('/etc/ssh/sshd_config.d/')).content;
    for (const l of ['PermitRootLogin no', 'PasswordAuthentication no']) expect(sshd).toContain(l);
    expect(c.runcmd).toEqual(expect.arrayContaining([['ufw', 'default', 'deny', 'incoming'], ['ufw', '--force', 'enable'], ['sshd', '-t']]));
    expect(c.packages).toEqual(expect.arrayContaining(['ufw', 'fail2ban', 'unattended-upgrades']));
  });
});

describe('負荷試験（k6）', () => {
  it('JavaScript として正しく、しきい値と接続先は環境変数から', () => {
    const src = read('k6-load-test.js');
    expect(() => transformSync(src, { loader: 'js', format: 'esm' })).not.toThrow();
    expect(src).toMatch(/__ENV\.BASE_URL/);
    for (const k of ['http_req_duration', 'http_req_failed', 'checks']) expect(src).toContain(`${k}:`);
    expect(src).toMatch(/abortOnFail: true/);
    expect(src).toMatch(/'Idempotency-Key'/);
  });
});
