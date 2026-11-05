import { mkdtempSync, readFileSync, writeFileSync, copyFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { spawnSync } from 'node:child_process';
import { describe, expect, it } from 'vitest';
import { createApp, json } from '../scripts/catalog/scaffold-library/httpApp';
import { createTestClient, expectApiError } from '../scripts/catalog/scaffold-library/apiTestKit';

const dir = join(__dirname, '../scripts/catalog/scaffold-library');
const read = (f: string) => readFileSync(join(dir, f), 'utf8');

describe('apiTestKit', () => {
  const app = createApp();
  app.post('/login', () => json({ ok: true }, { headers: { 'set-cookie': 'sid=abc123; Path=/; HttpOnly' } }));
  app.post('/logout', () => json({}, { headers: { 'set-cookie': 'sid=; Path=/; Max-Age=0' } }));
  app.get('/me', (c) => json({ cookie: c.req.headers.get('cookie'), auth: c.req.headers.get('authorization') }));
  app.post('/echo', async (c) => json(await c.req.json(), { status: 201 }));
  app.get('/text', () => new Response('plain', { headers: { 'content-type': 'text/plain' } }));
  app.get('/err', () => json({ error: { code: 'nope', message: 'だめ' } }, { status: 403 }));
  app.get('/nobody', () => new Response(null, { status: 204 }));

  it('JSON の送受信・テキスト・空ボディ', async () => {
    const c = createTestClient(app);
    const r = await c.post('/echo', { a: '日本語' });
    expect([r.status, r.body]).toEqual([201, { a: '日本語' }]);
    expect((await c.get('/text')).body).toBe('plain');
    expect((await c.get('/nobody')).body).toBe('');
    expect((await c.get('/missing')).status).toBe(404);
  });
  it('Cookie を引き継ぎ、Max-Age=0 で削除する。クライアント同士は独立', async () => {
    const c = createTestClient(app);
    await c.post('/login');
    expect((await c.get('/me')).body.cookie).toBe('sid=abc123');
    await c.post('/logout');
    expect((await c.get('/me')).body.cookie).toBeNull();
    await c.post('/login');
    expect((await createTestClient(app).get('/me')).body.cookie).toBeNull();
  });
  it('Bearer トークンの設定/解除と、明示した Authorization の優先', async () => {
    const c = createTestClient(app);
    c.setToken('tok');
    expect((await c.get('/me')).body.auth).toBe('Bearer tok');
    expect((await c.get('/me', { authorization: 'Bearer other' })).body.auth).toBe('Bearer other');
    c.setToken(null);
    expect((await c.get('/me')).body.auth).toBeNull();
  });
  it('expectApiError: 一致すれば通り、ステータス/コード/形式の不一致は例外', async () => {
    const c = createTestClient(app);
    expectApiError(await c.get('/err'), 403, 'nope');
    expect(() => expectApiError({ status: 403, headers: new Headers(), body: { error: { code: 'nope', message: 'x' } }, raw: new Response() }, 404)).toThrow(/expected status 404/);
    expect(() => expectApiError({ status: 403, headers: new Headers(), body: { error: { code: 'a', message: 'x' } }, raw: new Response() }, 403, 'b')).toThrow(/expected error code "b"/);
    expect(() => expectApiError({ status: 500, headers: new Headers(), body: 'oops', raw: new Response() }, 500)).toThrow(/malformed/);
  });
});

const hasPytest = spawnSync('python3', ['-m', 'pytest', '--version']).status === 0;
describe.skipIf(!hasPytest)('pytest_template.py', () => {
  it('テンプレートの fixture（db・外部通信の遮断・時刻固定）が pytest で動作する', () => {
    const tmp = mkdtempSync(join(tmpdir(), 'pytest-tpl-'));
    copyFileSync(join(dir, 'pytest_template.py'), join(tmp, 'conftest.py'));
    copyFileSync(join(dir, 'pytest_template.example.py'), join(tmp, 'test_example.py'));
    writeFileSync(join(tmp, 'test_extra.py'), [
      'import socket, time, pytest',
      'def test_frozen(frozen_now): assert time.time() == frozen_now.timestamp()',
      'def test_fk(db):',
      '    db.execute("CREATE TABLE a (id INTEGER PRIMARY KEY)")',
      '    db.execute("CREATE TABLE b (a_id INTEGER REFERENCES a(id))")',
      '    import sqlite3',
      '    with pytest.raises(sqlite3.IntegrityError): db.execute("INSERT INTO b VALUES (99)")',
      '@pytest.mark.network',
      'def test_marked_network_not_blocked():',
      '    s = socket.socket(); s.settimeout(0.2)',
      '    with pytest.raises(OSError) as e: s.connect(("127.0.0.1", 1))',
      '    assert "禁止" not in str(e.value)',
    ].join('\n'));
    const r = spawnSync('python3', ['-m', 'pytest', '-q', '-p', 'no:cacheprovider', tmp], { encoding: 'utf8', env: { ...process.env, PYTHONDONTWRITEBYTECODE: '1' } });
    expect(r.status, r.stdout + r.stderr).toBe(0);
    expect(r.stdout).toMatch(/5 passed/);
  });
});

describe('Markdown テンプレート', () => {
  it('見積もりテンプレート: 3 点見積もりの期待値と小計の計算が正しい', () => {
    const rows = [...read('estimate-template.md').matchAll(/^\| (\d+) \| .+? \| (\d+) \| (\d+) \| (\d+) \| ([\d.]+) \|/gm)];
    expect(rows.length).toBe(8);
    let sum = 0;
    for (const m of rows) {
      const [min, likely, max] = [Number(m[2]), Number(m[3]), Number(m[4])];
      expect(Number(m[5]), `No.${m[1]}`).toBeCloseTo(Math.round(((min + 4 * likely + max) / 6) * 10) / 10, 5);
      sum += Number(m[5]);
    }
    const subtotal = /\*\*小計\*\*|\| \| \*\*小計\*\* \|[^\n]*\*\*([\d.]+)\*\*/.exec(read('estimate-template.md'));
    expect(Number(subtotal?.[1])).toBeCloseTo(sum, 5);
  });
  it('見積もりテンプレート: 前提・対象外・変更管理・保守の節がある', () => {
    const t = read('estimate-template.md');
    for (const h of ['## 1. 前提条件', '## 5. 対象外', '## 6. 変更管理', '## 8. 保守']) expect(t).toContain(h);
  });
  it('チェックリスト類: 節とチェック項目が十分にあり、チェックボックス形式が崩れていない', () => {
    for (const [f, minItems, minSections] of [['security-checklist.md', 50, 10], ['delivery-checklist.md', 28, 6], ['requirements-hearing-sheet.md', 35, 8]] as const) {
      const t = read(f);
      const items = t.split('\n').filter((l) => /^- \[[ x]\]/.test(l));
      expect(items.length, f).toBeGreaterThanOrEqual(minItems);
      expect(t.split('\n').filter((l) => /^## \d+\./.test(l)).length, f).toBeGreaterThanOrEqual(minSections);
      expect(t.split('\n').filter((l) => /^- \[(?![ x]\])/.test(l)), `${f} の壊れたチェックボックス`).toEqual([]);
      expect(new Set(items).size, `${f} に重複項目`).toBe(items.length);
    }
  });
  it('セキュリティチェックリストは主要な脅威を網羅している', () => {
    const t = read('security-checklist.md');
    for (const kw of ['IDOR', 'SSRF', 'CSRF', 'CSP', 'ReDoS', 'オープンリダイレクト', 'CSV インジェクション', 'マスアサインメント', 'HttpOnly', 'HSTS', 'マジックバイト', 'npm audit', 'プレースホルダー']) expect(t, kw).toContain(kw);
  });
  it('README テンプレート: 必須の節と、コードブロックの対応が取れている', () => {
    const t = read('readme-template.md');
    for (const h of ['## セットアップ', '## 環境変数', '## デプロイ', '## 運用', '## 障害時の対応']) expect(t).toContain(h);
    expect((t.match(/^```/gm) ?? []).length % 2).toBe(0);
  });
  it('どのテンプレートにも実在しそうな秘密情報が含まれていない', () => {
    for (const f of ['security-checklist.md', 'estimate-template.md', 'delivery-checklist.md', 'requirements-hearing-sheet.md', 'readme-template.md']) {
      expect(read(f), f).not.toMatch(/sk_live_|AKIA[0-9A-Z]{16}|-----BEGIN [A-Z ]*PRIVATE KEY|xox[bp]-[0-9a-z-]{10,}|ghp_[A-Za-z0-9]{20,}/);
    }
  });
});
