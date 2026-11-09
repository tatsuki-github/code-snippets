import { execFileSync, spawnSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { beforeAll, describe, expect, it } from 'vitest';

const dir = join(__dirname, '../scripts/catalog/scaffold-library');
const read = (f: string) => readFileSync(join(dir, f), 'utf8');
const python = spawnSync('python3', ['-c', 'import yaml, tomllib']).status === 0;
const parse = <T = Record<string, any>>(kind: 'yaml' | 'toml', f: string): T => JSON.parse(execFileSync('python3', ['-c', kind === 'yaml' ? 'import sys,json,yaml;print(json.dumps(yaml.safe_load(open(sys.argv[1]))))' : 'import sys,json,tomllib;print(json.dumps(tomllib.load(open(sys.argv[1],"rb"))))', join(dir, f)], { encoding: 'utf8' })) as T;
const d = python ? describe : describe.skip;
const workflows = ['ci-node.yml', 'deploy-cloudflare.yml', 'docker-publish.yml'];

d('GitHub Actions ワークフロー', () => {
  for (const f of workflows) {
    describe(f, () => {
      let w: Record<string, any>;
      beforeAll(() => { w = parse('yaml', f); });
      it('YAML として正しく、権限は明示され最小限（write は必要なものだけ）', () => {
        expect(w.name).toBeTruthy();
        expect(w.permissions, 'permissions を明示する').toBeTruthy();
        expect(w.permissions.contents).toBe('read');
        for (const v of Object.values(w.permissions)) expect(['read', 'write', 'none']).toContain(v);
      });
      it('すべてのジョブにタイムアウトがあり、外部アクションは主要バージョンで固定されている（@main/@master/@latest 禁止）', () => {
        for (const [name, job] of Object.entries<any>(w.jobs)) {
          expect(job['timeout-minutes'], `${name} に timeout-minutes`).toBeGreaterThan(0);
          for (const step of job.steps) if (step.uses) expect(step.uses, step.uses).toMatch(/@v?\d+(\.\d+)*$|@[0-9a-f]{40}$/);
        }
      });
      it('on: トリガーが定義され、pull_request_target を使っていない（外部 PR のコードに秘密情報を渡さない）', () => {
        const on = w.on ?? w.true; // YAML 1.1 では `on` が true に解釈される
        expect(on).toBeTruthy();
        expect(JSON.stringify(on)).not.toContain('pull_request_target');
      });
    });
  }
  it('CI: 並行実行の制御・キャッシュ・npm ci・型検査/テスト/ビルド', () => {
    const w = parse('yaml', 'ci-node.yml');
    expect(w.concurrency.group).toContain('github.ref');
    const steps = JSON.stringify(w.jobs.test.steps);
    for (const s of ['npm ci', 'tsc --noEmit', 'npm test', 'npm run build', '"cache":"npm"']) expect(steps).toContain(s);
    expect(w.jobs.test.strategy['fail-fast']).toBe(false);
  });
  it('デプロイ: フォーク PR を除外し、外部入力（ブランチ名）をコマンドへ直接埋め込まず env 経由で渡す', () => {
    const text = read('deploy-cloudflare.yml');
    const w = parse('yaml', 'deploy-cloudflare.yml');
    expect(w.jobs.deploy.if).toContain('head.repo.full_name == github.repository');
    expect(w.concurrency['cancel-in-progress']).toBe(false);
    const deployStep = w.jobs.deploy.steps.find((s: any) => s.uses?.startsWith('cloudflare/wrangler-action'));
    expect(deployStep.with.command).not.toMatch(/\$\{\{/); // コマンド文字列に ${{ }} を埋め込まない
    expect(deployStep.env.BRANCH_NAME).toContain('github.head_ref');
    expect(text).not.toMatch(/CLOUDFLARE_API_TOKEN:\s*[A-Za-z0-9]{20,}/); // 秘密情報の直書きがない
  });
  it('Docker 公開: GHCR へ GITHUB_TOKEN で認証し、パッケージ書き込み権限だけを付与', () => {
    const w = parse('yaml', 'docker-publish.yml');
    expect(w.permissions).toEqual({ contents: 'read', packages: 'write' });
    const login = w.jobs['build-and-push'].steps.find((s: any) => s.uses?.startsWith('docker/login-action'));
    expect(login.with.password).toBe('${{ secrets.GITHUB_TOKEN }}');
    expect(JSON.stringify(w.on ?? w.true)).toContain('v*'); // YAML 1.1 では `on` が true キーになる
  });
  it('Dependabot: 3 エコシステムが週次で設定されている', () => {
    const c = parse('yaml', 'dependabot.yml');
    expect(c.version).toBe(2);
    expect(c.updates.map((u: any) => u['package-ecosystem']).sort()).toEqual(['docker', 'github-actions', 'npm']);
    for (const u of c.updates) expect(u.schedule.interval).toBe('weekly');
  });
});

d('docker-compose.dev.yml', () => {
  let c: Record<string, any>;
  beforeAll(() => { c = parse('yaml', 'docker-compose.dev.yml'); });
  it('docker compose config で検証でき、パスワード未設定なら明確なエラーになる', () => {
    const ok = spawnSync('docker', ['compose', '-f', join(dir, 'docker-compose.dev.yml'), 'config', '-q'], { env: { ...process.env, POSTGRES_PASSWORD: 'x' }, encoding: 'utf8' });
    if (ok.error || /docker: command not found/.test(ok.stderr)) return; // docker が無い環境ではスキップ
    expect(ok.status, ok.stderr).toBe(0);
    const ng = spawnSync('docker', ['compose', '-f', join(dir, 'docker-compose.dev.yml'), 'config', '-q'], { env: { ...process.env, POSTGRES_PASSWORD: '' }, encoding: 'utf8' });
    expect(ng.status).not.toBe(0);
    expect(ng.stderr).toContain('POSTGRES_PASSWORD');
  });
  it('DB・Redis はローカルにのみ公開し、ヘルスチェックと起動順がある。パスワードの直書きがない', () => {
    for (const s of ['db', 'redis']) {
      expect(c.services[s].healthcheck).toBeTruthy();
      for (const p of c.services[s].ports) expect(p).toMatch(/^127\.0\.0\.1:/);
    }
    expect(c.services.app.depends_on.db.condition).toBe('service_healthy');
    expect(c.services.app.depends_on.redis.condition).toBe('service_healthy');
    expect(c.services.db.environment.POSTGRES_PASSWORD).toContain('${POSTGRES_PASSWORD:?');
    expect(read('docker-compose.dev.yml')).not.toMatch(/PASSWORD:\s*(?!\$)[A-Za-z0-9]+\s*$/m);
    expect(c.volumes).toHaveProperty('db-data');
  });
});

describe('Dockerfile', () => {
  for (const f of ['Dockerfile.node', 'Dockerfile.python']) {
    describe(f, () => {
      const text = read(f);
      const lines = text.split('\n').filter((l) => l.trim() && !l.trim().startsWith('#'));
      it('非 root で実行し、HEALTHCHECK・EXPOSE・CMD がある', () => {
        expect(lines.some((l) => /^USER\s+(?!root)/.test(l))).toBe(true);
        for (const k of ['HEALTHCHECK', 'EXPOSE', 'CMD']) expect(text).toContain(k);
        const user = lines.findIndex((l) => l.startsWith('USER'));
        const cmd = lines.findIndex((l) => l.startsWith('CMD'));
        expect(user).toBeLessThan(cmd);
      });
      it(':latest を使わず、秘密情報（ENV/ARG のキー・パスワード）を埋め込まない', () => {
        expect(text).not.toMatch(/FROM\s+\S+:latest/);
        expect(text).not.toMatch(/^(ENV|ARG)\s+\S*(SECRET|PASSWORD|TOKEN|KEY)\S*\s*=?\s*\S+/im);
        for (const l of lines.filter((x) => x.startsWith('FROM'))) expect(l).toMatch(/FROM\s+\S+:\S+/);
      });
    });
  }
  it('Node: 依存を先にコピーしてキャッシュを効かせ、npm ci（再現可能）と tini を使う', () => {
    const t = read('Dockerfile.node');
    expect(t.indexOf('COPY package.json package-lock.json')).toBeLessThan(t.indexOf('COPY . .'));
    expect(t).toContain('npm ci');
    expect(t).toContain('--omit=dev');
    expect(t).toContain('tini');
    expect(t).toMatch(/NODE_ENV=production/);
  });
  it('Python: 依存を先にインストールし、pip キャッシュを残さない', () => {
    const t = read('Dockerfile.python');
    expect(t.indexOf('pip install')).toBeLessThan(t.indexOf('COPY --chown=app:app . .'));
    expect(t).toContain('PIP_NO_CACHE_DIR=1');
  });
});

d('wrangler.toml', () => {
  it('TOML として正しく、必須項目があり、秘密情報を含まない', () => {
    const t = parse('toml', 'wrangler.toml');
    expect(t).toMatchObject({ name: expect.any(String), main: expect.any(String), compatibility_date: expect.stringMatching(/^\d{4}-\d{2}-\d{2}$/) });
    expect(t.compatibility_flags).toContain('nodejs_compat');
    expect(t.env.staging.name).not.toBe(t.name);
    expect(read('wrangler.toml')).not.toMatch(/(secret|token|password)\s*=\s*"[^"<]{8,}"/i);
  });
});
