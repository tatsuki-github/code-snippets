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

describe('文書テンプレートの構成（議事録・障害報告書・変更管理・WBS・稟議書・日報週報）', () => {
  const need: Record<string, string[]> = {
    'meeting-minutes-template.md': ['## 2. 決定事項', '## 3. 宿題', '## 4. 未決事項', '| 担当 | 期限 |'],
    'incident-report-template.md': ['## 3. 時系列', '## 4. 原因', '## 6. 再発防止策', '根本原因'],
    'change-request-template.md': ['## 5. 切り戻し計画', '## 4. 事前確認', '## 7. 承認と結果', '標準（定型・事前承認済み）'],
    'wbs-risk-register-template.md': ['## 1. WBS', '## 2. 課題管理表', '## 3. リスク管理表', '先行作業'],
    'ringi-request-template.md': ['## 1. 申請の要点', '現状維持', '## 6. 決裁ルート', '投資回収期間'],
    'daily-weekly-report-template.md': ['## 日報', '## 週報', '困っていること', '進捗の状況'],
  };
  for (const [file, parts] of Object.entries(need)) {
    it(`${file}: 必須の見出しと列がある。使い方の例ファイルも対になっている`, () => {
      const t = read(file);
      for (const part of parts) expect(t, part).toContain(part);
      expect(read(file.replace('.md', '.example.md')).length).toBeGreaterThan(100);
    });
  }
  it('リスク管理表の例: 点数 = 発生確率 × 影響度（2 × 3 = 6）で、6 以上は対策必須と書いてある', () => {
    const t = read('wbs-risk-register-template.md');
    const row = /\| R-1 \|[^|]*\| (\d) \| (\d) \| (\d+) \|/.exec(t)!;
    expect(Number(row[1]) * Number(row[2])).toBe(Number(row[3]));
    expect(t).toContain('6 以上は対策を必須');
  });
  it('どのテンプレートも未記入の記号（TODO・XXX）を残していない', () => {
    for (const file of Object.keys(need)) expect(read(file)).not.toMatch(/TODO|XXX/);
  });
});

describe('法務・事業の文書テンプレート（利用規約・プライバシーポリシー・特商法・事業計画・ペルソナ）', () => {
  const need: Record<string, string[]> = {
    'terms-of-service-template.md': ['第 5 条（禁止事項）', '第 9 条（免責', '第 11 条（規約の変更）', '専門家'],
    'privacy-policy-template.md': ['## 3. 利用目的', '## 4. 第三者への提供', '## 7. 保有期間', '## 8. 本人の権利', '外国にある第三者'],
    'tokushoho-template.md': ['販売事業者', '返品・交換', '定期購入', '支払方法', 'クーリング・オフはなく'],
    'business-plan-template.md': ['## 3. 売上の計画', '損益分岐点', '## 5. 資金計画', '感度'],
    'persona-journey-template.md': ['## 1. ペルソナ', '## 2. カスタマージャーニー', '## 3. 改善の優先順位', '根拠'],
  };
  for (const [file, parts] of Object.entries(need)) {
    it(`${file}: 必須の項目がある。使い方の例ファイルも対になっている`, () => {
      const t = read(file);
      for (const part of parts) expect(t, part).toContain(part);
      expect(read(file.replace('.md', '.example.md')).length).toBeGreaterThan(100);
    });
  }
  it('法務の骨子には、法的助言ではない旨と専門家の確認を求める注意がある', () => {
    for (const f of ['terms-of-service-template.md', 'privacy-policy-template.md', 'tokushoho-template.md']) expect(read(f)).toMatch(/骨子|専門家|確認/);
    expect(read('terms-of-service-template.md')).toContain('弁護士');
  });
  it('事業計画の例の数字: 売上 = 新規顧客数 × 客単価、営業利益 = 売上 - 費用の合計（3 年分）', () => {
    const t = read('business-plan-template.md');
    const row = (label: string) => t.split('\n').find((l) => l.startsWith(`| ${label}`))!.split('|').slice(2, 5).map((x) => Number(x.replace(/,/g, '').trim()));
    const cust = row('新規顧客数'), price = row('客単価（年）'), sales = row('売上高');
    const cost = ['売上原価', '人件費', '広告宣伝費', '家賃・システム費・その他'].map((l) => t.split('\n').find((x) => x.startsWith(`| ${l}`))!.split('|').slice(3, 6).map((v) => Number(v.replace(/,/g, '').trim())));
    const profit = t.split('\n').find((l) => l.startsWith('| 営業利益'))!.split('|').slice(3, 6).map((v) => Number(v.replace(/,/g, '').trim()));
    for (let y = 0; y < 3; y++) {
      expect(cust[y]! * price[y]!, `売上 ${y + 1} 年目`).toBe(sales[y]);
      expect(sales[y]! - cost.reduce((s, c) => s + c[y]!, 0), `営業利益 ${y + 1} 年目`).toBe(profit[y]);
    }
  });
  it('どのテンプレートも TODO・XXX を残していない', () => {
    for (const file of Object.keys(need)) expect(read(file)).not.toMatch(/TODO|XXX/);
  });
});
