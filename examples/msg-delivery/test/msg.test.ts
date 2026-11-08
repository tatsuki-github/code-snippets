import { describe, expect, it } from 'vitest';
import { PW, SECRET, SITE, world, type World } from './helpers';
import { expectApiError } from '../src/lib/apiTestKit';
import { totp } from '../src/lib/totp';

const otp = (w: World, secret: string, offsetSec = 0) => totp(secret, { now: w.clock.get().getTime() + offsetSec * 1000 });
const login = (w: World, email: string, extra: object = {}) => w.client().post('/api/auth/login', { email, password: PW, ...extra });
const newUser = async (w: World, email: string) => { await w.client().post('/api/signup', { orgName: `${email} の組織`, email, password: PW }); return w.login(email); };

describe('二要素認証(TOTP)', () => {
  it('設定 → 確認コードで有効化 → ログインに確認コードが必要になる。リカバリーコードは有効化の応答でだけ表示', async () => {
    const w = await world();
    const c = await newUser(w, 'new@x.example.com');
    const s = await c.post('/api/mfa/setup');
    expect(s.body.otpauthUri).toContain('otpauth://totp/');
    expect((await c.get('/api/mfa')).body).toEqual({ enabled: false, recoveryCodesLeft: 0 });
    expect((await login(w, 'new@x.example.com')).status).toBe(200); // 確認前は有効ではない
    expectApiError(await c.post('/api/mfa/enable', { code: '000000' }), 401, 'invalid_code');
    const en = await c.post('/api/mfa/enable', { code: await otp(w, s.body.secret) });
    expect(en.body.recoveryCodes).toHaveLength(8);
    expect(en.headers.get('cache-control')).toBe('no-store');
    expect((await c.get('/api/mfa')).body).toEqual({ enabled: true, recoveryCodesLeft: 8 });
    expectApiError(await login(w, 'new@x.example.com'), 401, 'otp_required');
    expectApiError(await login(w, 'new@x.example.com', { otp: '123456' }), 401, 'invalid_credentials');
    w.clock.advance(60_000); // 有効化に使ったコードの次のコード
    expect((await login(w, 'new@x.example.com', { otp: await otp(w, s.body.secret) })).status).toBe(200);
  });
  it('同じコードの使い回し(リプレイ)は拒否。同時に同じコードで 2 回ログインしても成功は 1 回', async () => {
    const w = await world();
    const c = await newUser(w, 'new@x.example.com');
    const { secret } = await w.enableMfa(c);
    w.clock.advance(60_000);
    const code = await otp(w, secret);
    const rs = await Promise.all([login(w, 'new@x.example.com', { otp: code }), login(w, 'new@x.example.com', { otp: code })]);
    expect(rs.map((r) => r.status).sort()).toEqual([200, 401]);
    expectApiError(await login(w, 'new@x.example.com', { otp: code }), 401);
  });
  it('リカバリーコードは 1 回だけ使え、使うと残りが減る。大文字小文字・ハイフンの違いは吸収', async () => {
    const w = await world();
    const c = await newUser(w, 'new@x.example.com');
    const { recoveryCodes } = await w.enableMfa(c);
    expect((await login(w, 'new@x.example.com', { otp: recoveryCodes[0] })).status).toBe(200);
    expectApiError(await login(w, 'new@x.example.com', { otp: recoveryCodes[0] }), 401);
    expect((await login(w, 'new@x.example.com', { otp: recoveryCodes[1]!.replace('-', ' ') })).status).toBe(200);
    expect((await c.get('/api/mfa')).body.recoveryCodesLeft).toBe(6);
    expectApiError(await login(w, 'new@x.example.com', { otp: 'aaaaa-bbbbb' }), 401);
  });
  it('秘密鍵は暗号化して保存され、別のユーザーへ貼り替えても使えない。設定済みの再設定は拒否、無効化にはコードが必要', async () => {
    const w = await world();
    const a = await newUser(w, 'a@x.example.com'), b = await newUser(w, 'b@x.example.com');
    const { secret } = await w.enableMfa(a);
    await w.enableMfa(b);
    const enc = (id: number) => (w.db.prepare('SELECT secret_enc AS s FROM mfa WHERE user_id = ?').get(id) as { s: string }).s;
    expect(enc(w.userId('a@x.example.com'))).not.toContain(secret);
    w.db.prepare('UPDATE mfa SET secret_enc = ? WHERE user_id = ?').run(enc(w.userId('a@x.example.com')), w.userId('b@x.example.com')); // 暗号文の貼り替え
    w.clock.advance(60_000);
    expectApiError(await login(w, 'b@x.example.com', { otp: await otp(w, secret) }), 401); // 復号に失敗する(AAD にユーザーが入っている)
    expectApiError(await a.post('/api/mfa/setup'), 409, 'already_enabled');
    expectApiError(await a.post('/api/mfa/disable', { code: '000000' }), 401);
    w.clock.advance(60_000);
    expect((await a.post('/api/mfa/disable', { code: await otp(w, secret) })).status).toBe(204);
    expect((await login(w, 'a@x.example.com')).status).toBe(200);
  });
});

describe('権限(組織・アカウント・ロール)', () => {
  it('他の組織のアカウントは存在しない扱い。一覧には自分の見えるものだけ', async () => {
    const w = await world();
    expect((await w.viewer.get('/api/accounts')).body.accounts.map((a: { id: string }) => a.id)).toEqual([w.accA.id]); // 割り当てのない A社 サブ は見えない
    expect((await w.ownerA.get('/api/accounts')).body.accounts).toHaveLength(2);
    expect((await w.ownerB.get('/api/accounts')).body.accounts).toHaveLength(1);
    expectApiError(await w.ownerB.get(`/api/accounts/${w.accA.id}/popups`), 404);
    expectApiError(await w.ownerB.post(`/api/accounts/${w.accA.id}/popups`, w.popup()), 404);
    expectApiError(await w.viewer.get(`/api/accounts/${w.accA2.id}/popups`), 404);
    expectApiError(await w.ownerB.get(`/api/accounts/${w.accA.id}/stats?from=2026-11-01&to=2026-11-30`), 404);
  });
  it('viewer は閲覧のみ、editor は作成・編集まで(配信開始は不可)、admin は配信開始まで。アカウント作成はオーナーだけ', async () => {
    const w = await world();
    const mk = (c: typeof w.viewer) => c.post(`/api/accounts/${w.accA.id}/popups`, w.popup());
    expectApiError(await mk(w.viewer), 403);
    const id = (await mk(w.editor)).body.popup.id as string;
    expect((await w.viewer.get(`/api/accounts/${w.accA.id}/popups`)).body.popups).toHaveLength(1);
    expectApiError(await w.editor.post(`/api/accounts/${w.accA.id}/popups/${id}/activate`), 403);
    expectApiError(await w.admin.post(`/api/accounts/${w.accA.id}/popups/${id}/activate`), 403, 'mfa_required'); // 管理者でも MFA が無いと配信開始できない
    expect((await w.ownerA.post(`/api/accounts/${w.accA.id}/popups/${id}/activate`)).status).toBe(200);
    expectApiError(await w.admin.post('/api/accounts', { name: 'x', channelSecret: SECRET }), 403);
    expectApiError(await w.editor.get('/api/members'), 403);
    expectApiError(await w.editor.post('/api/invitations', { email: 'x@a.example.com' }), 403);
  });
  it('配信中の変更は管理者だけ(editor は一時停止を依頼して編集)。楽観ロックで古い版は 409', async () => {
    const w = await world();
    const id = await w.live();
    const body = (name: string, version = 2) => ({ version, popup: w.popup({ name }) });
    expectApiError(await w.editor.patch(`/api/accounts/${w.accA.id}/popups/${id}`, body('編集')), 403);
    expect((await w.ownerA.patch(`/api/accounts/${w.accA.id}/popups/${id}`, body('管理者の編集'))).body).toEqual({ id, version: 3 });
    expectApiError(await w.ownerA.patch(`/api/accounts/${w.accA.id}/popups/${id}`, body('古い版', 2)), 409);
    expect((await w.editor.post(`/api/accounts/${w.accA.id}/popups/${id}/pause`)).body.popup.status).toBe('paused'); // 一時停止は editor でもできる
    expect((await w.editor.patch(`/api/accounts/${w.accA.id}/popups/${id}`, body('編集 2', 4))).status).toBe(200);
  });
  it('ロールの付与・変更・解除はオーナー + MFA。オーナー自身のロールは変えられない。履歴が残る', async () => {
    const w = await world();
    const editorId = w.userId('editor@a.example.com');
    const url = (acc: string, uid: number) => `/api/accounts/${acc}/members/${uid}`;
    expect((await w.ownerA.put(url(w.accA2.id, editorId), { role: 'viewer' })).status).toBe(200);
    expect((await w.editor.get(`/api/accounts/${w.accA2.id}/popups`)).status).toBe(200);
    expect((await w.ownerA.put(url(w.accA2.id, editorId), { role: 'admin' })).status).toBe(200);
    expect((await w.ownerA.put(url(w.accA2.id, editorId), {})).status).toBe(200); // 解除
    expectApiError(await w.editor.get(`/api/accounts/${w.accA2.id}/popups`), 404);
    expectApiError(await w.ownerA.put(url(w.accA.id, w.userId('owner@a.example.com')), { role: 'viewer' }), 422);
    expectApiError(await w.ownerA.put(url(w.accA.id, w.userId('owner@b.example.com')), { role: 'viewer' }), 404); // 他組織のユーザー
    expectApiError(await w.ownerA.put(url(w.accB.id, editorId), { role: 'viewer' }), 404); // 他組織のアカウント
    expectApiError(await w.admin.put(url(w.accA.id, editorId), { role: 'viewer' }), 403);
    const h = w.db.prepare("SELECT action, json_extract(new_values, '$.role') AS r FROM audit_log WHERE table_name = 'account_roles' AND row_id = ? ORDER BY id").all(`${w.accA2.id}:${editorId}`) as { action: string; r: string }[];
    expect(h.map((x) => x.r)).toEqual(['viewer', 'admin']);
  });
  it('MFA を持たないオーナーは、招待・ロール変更ができない', async () => {
    const w = await world();
    const c = await newUser(w, 'nomfa@x.example.com');
    expectApiError(await c.post('/api/invitations', { email: 'y@x.example.com' }), 403, 'mfa_required');
    const acc = (await c.post('/api/accounts', { name: 'x', channelSecret: SECRET })).body.account;
    expectApiError(await c.put(`/api/accounts/${acc.id}/members/${w.userId('nomfa@x.example.com')}`, { role: 'viewer' }), 403, 'mfa_required');
  });
});

describe('招待', () => {
  it('招待メールのリンクから登録できる。許可内容は招待に固定され、トークンは DB に保存されない', async () => {
    const w = await world();
    const r = await w.ownerA.post('/api/invitations', { email: 'New@A.example.com', accountRoles: [{ accountId: w.accA2.id, role: 'editor' }] });
    expect(r.status).toBe(201);
    expect(r.body).not.toHaveProperty('token');
    const mail = w.emailBody('new@a.example.com');
    expect(mail).toContain('https://app.example.com/invitations/accept?token=');
    const token = w.tokenOf('new@a.example.com');
    expect(JSON.stringify(w.db.prepare('SELECT * FROM invitations').all())).not.toContain(token);
    expect((await w.ownerA.get('/api/invitations')).body.invitations).toMatchObject([{ email: 'new@a.example.com' }]);
    expect(JSON.stringify((await w.ownerA.get('/api/invitations')).body)).not.toContain('accountRoles');
    const acc = await w.client().post('/api/invitations/accept', { token, password: PW });
    expect(acc.status).toBe(201);
    const me = await w.login('new@a.example.com');
    expect((await me.get('/api/accounts')).body.accounts).toEqual([expect.objectContaining({ id: w.accA2.id, role: 'editor' })]); // 招待で決めたロールだけ
    expectApiError(await w.client().post('/api/invitations/accept', { token, password: PW }), 422); // 2 回目は使えない
    expect((await w.ownerA.get('/api/invitations')).body.invitations).toEqual([]);
  });
  it('期限切れ・失効・再送(古いリンクは無効)・不正なトークンは拒否', async () => {
    const w = await world();
    await w.ownerA.post('/api/invitations', { email: 'late@a.example.com' });
    const old = w.tokenOf('late@a.example.com');
    w.clock.advance(73 * 3600_000);
    expectApiError(await w.client().post('/api/invitations/accept', { token: old, password: PW }), 422);
    await w.ownerA.post('/api/invitations', { email: 'again@a.example.com' });
    const first = w.tokenOf('again@a.example.com');
    await w.ownerA.post('/api/invitations', { email: 'again@a.example.com' }); // 再送
    expectApiError(await w.client().post('/api/invitations/accept', { token: first, password: PW }), 422);
    expect((await w.client().post('/api/invitations/accept', { token: w.tokenOf('again@a.example.com'), password: PW })).status).toBe(201);
    await w.ownerA.post('/api/invitations', { email: 'revoke@a.example.com' });
    const id = (await w.ownerA.get('/api/invitations')).body.invitations[0].id as string;
    expect((await w.ownerA.delete(`/api/invitations/${id}`)).status).toBe(204);
    expectApiError(await w.client().post('/api/invitations/accept', { token: w.tokenOf('revoke@a.example.com'), password: PW }), 422);
    expectApiError(await w.ownerA.delete(`/api/invitations/${id}`), 404);
    for (const bad of ['', 'short', 'x'.repeat(300), '<script>', 'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA']) expect([422, 400]).toContain((await w.client().post('/api/invitations/accept', { token: bad, password: PW })).status);
  });
  it('登録済みのメールへの招待・他組織のアカウントを指定した招待・重複は拒否。他組織の招待は取り消せない', async () => {
    const w = await world();
    expectApiError(await w.ownerA.post('/api/invitations', { email: 'viewer@a.example.com' }), 409);
    expectApiError(await w.ownerA.post('/api/invitations', { email: 'x@a.example.com', accountRoles: [{ accountId: w.accB.id, role: 'admin' }] }), 422);
    expectApiError(await w.ownerA.post('/api/invitations', { email: 'x@a.example.com', accountRoles: [{ accountId: w.accA.id, role: 'admin' }, { accountId: w.accA.id, role: 'viewer' }] }), 422);
    expectApiError(await w.ownerA.post('/api/invitations', { email: 'bad', accountRoles: [] }), 422);
    await w.ownerA.post('/api/invitations', { email: 'x@a.example.com' });
    const id = (await w.ownerA.get('/api/invitations')).body.invitations[0].id as string;
    expectApiError(await w.ownerB.delete(`/api/invitations/${id}`), 404);
    expect((await w.ownerB.get('/api/invitations')).body.invitations).toEqual([]);
  });
  it('受諾の間にアカウントが削除されていたら、権限を付けずに拒否する', async () => {
    const w = await world();
    const acc = (await w.ownerA.post('/api/accounts', { name: '一時', channelSecret: SECRET })).body.account;
    await w.ownerA.post('/api/invitations', { email: 'ghost@a.example.com', accountRoles: [{ accountId: acc.id, role: 'admin' }] });
    w.db.prepare('DELETE FROM accounts WHERE id = ?').run(acc.id);
    expectApiError(await w.client().post('/api/invitations/accept', { token: w.tokenOf('ghost@a.example.com'), password: PW }), 422);
    expect(w.db.prepare("SELECT 1 FROM users WHERE email = 'ghost@a.example.com'").get()).toBeUndefined();
  });
  it('組織の新規登録は回数を制限し、同じメールは拒否', async () => {
    const w = await world({ rate: { signup: 4 } }); // 世界の準備で 2 回使う(A社・B社)ので、残りは 2 回
    const codes: number[] = [];
    for (const e of ['s1@x.example.com', 's2@x.example.com', 's3@x.example.com']) codes.push((await w.client().post('/api/signup', { orgName: 'x', email: e, password: PW })).status);
    expect(codes).toEqual([201, 201, 429]);
    expectApiError(await w.client().post('/api/signup', { orgName: 'dup', email: 'owner@a.example.com', password: PW }), 429); // 上限後は何を送っても同じ
  });
  it('同じメールでの新規登録は拒否(上限内なら 409)', async () => {
    const w = await world();
    expectApiError(await w.client().post('/api/signup', { orgName: 'dup', email: 'OWNER@a.example.com', password: PW }), 409);
    expect(w.db.prepare('SELECT COUNT(*) AS n FROM orgs').get()).toEqual({ n: 2 }); // 失敗した登録の組織は残らない(トランザクションごと取り消される)
  });
});
