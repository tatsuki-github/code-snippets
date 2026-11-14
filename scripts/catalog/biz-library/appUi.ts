/**
 * 管理画面の HTML（サーバーで描画・JavaScript なし）。appRuntime が使う。
 * すべての文字をエスケープする。スタイルは /assets/app.css から読み込む（CSP の style-src 'self' で足りる）。
 */
import type { Entity, Field, NormalizedSpec } from './appSpec';

export const CSS = `
*{box-sizing:border-box}
html{font-family:system-ui,-apple-system,'Hiragino Sans','Yu Gothic UI','Meiryo',sans-serif;line-height:1.6;color:#1c1f24;-webkit-text-size-adjust:100%}
body{margin:0;background:#f6f7f9}
a{color:#0b5cad}
header.top{background:#1c1f24;color:#fff;display:flex;flex-wrap:wrap;align-items:center;gap:8px 20px;padding:10px 20px}
header.top a{color:#fff;text-decoration:none;padding:4px 2px;border-bottom:2px solid transparent}
header.top a:hover,header.top a[aria-current=page]{border-bottom-color:#fff}
header.top .brand{font-weight:700;margin-right:8px}
header.top form{margin:0 0 0 auto;display:flex;align-items:center;gap:10px}
main{max-width:1100px;margin:0 auto;padding:24px 20px 64px}
h1{font-size:1.5rem;margin:0 0 16px}
.bar{display:flex;flex-wrap:wrap;gap:10px;align-items:center;margin-bottom:16px}
.bar form{display:flex;gap:8px;flex-wrap:wrap}
.bar input[type=text]{width:260px;margin:0}
.btn,button{display:inline-block;background:#0b5cad;color:#fff;border:2px solid #0b5cad;border-radius:6px;padding:7px 16px;font:inherit;cursor:pointer;text-decoration:none;line-height:1.4}
.btn.ghost,button.ghost{background:#fff;color:#0b5cad}
button.danger{background:#b91c1c;border-color:#b91c1c}
header.top button{background:transparent;border-color:#fff}
a:focus-visible,button:focus-visible,input:focus-visible,select:focus-visible,textarea:focus-visible{outline:3px solid #f59e0b;outline-offset:2px}
.card{background:#fff;border:1px solid #e5e7eb;border-radius:10px;padding:20px}
.cards{display:grid;grid-template-columns:repeat(auto-fit,minmax(200px,1fr));gap:16px}
.cards .n{font-size:2rem;font-weight:700}
.table-wrap{overflow-x:auto;background:#fff;border:1px solid #e5e7eb;border-radius:10px}
table{border-collapse:collapse;width:100%}
th,td{padding:10px 12px;border-bottom:1px solid #eef0f3;text-align:left;vertical-align:top;white-space:nowrap}
th a{color:inherit;text-decoration:none}
tbody tr:last-child td{border-bottom:0}
.pager{display:flex;gap:12px;align-items:center;margin-top:16px}
form.edit{max-width:640px;display:grid;gap:16px}
label{font-weight:700;display:block}label small{font-weight:400;color:#b91c1c;margin-left:6px}
input[type=text],input[type=email],input[type=number],input[type=date],input[type=password],select,textarea{width:100%;padding:9px 11px;border:1px solid #9ca3af;border-radius:6px;font:inherit;margin-top:4px;background:#fff}
textarea{min-height:120px}
.err{color:#b91c1c;font-size:.9rem;margin:4px 0 0}
.flash{background:#ecfdf5;border:1px solid #a7f3d0;border-radius:8px;padding:10px 14px;margin-bottom:16px}
.flash.bad{background:#fef2f2;border-color:#fecaca;color:#7f1d1d}
.muted{color:#6b7280}
.login{max-width:380px;margin:80px auto}
.actions{display:flex;gap:10px;flex-wrap:wrap}
.nav{display:flex;gap:16px;flex-wrap:wrap}
.badge{display:inline-block;min-width:1.4em;margin-left:6px;padding:0 6px;border-radius:999px;background:#dc2626;color:#fff;font-size:.8rem;text-align:center;line-height:1.5}
.panel{max-width:640px;margin-top:32px}.panel h2{font-size:1.1rem;margin:0 0 12px}
.state{display:inline-block;padding:2px 12px;border-radius:999px;background:#e0ecfa;color:#0b3f78;font-weight:700}
.locked{background:#f3f4f6;color:#374151}
.steps-form{display:grid;gap:8px;margin:0 0 16px;padding:12px;border:1px solid #e5e7eb;border-radius:8px;background:#fff}
.hist{list-style:none;margin:0;padding:0}.hist li{padding:8px 0;border-bottom:1px solid #eef0f3}.hist small{color:#6b7280}
.files{list-style:none;margin:0 0 16px;padding:0}.files li{display:flex;gap:12px;align-items:center;flex-wrap:wrap;padding:8px 0;border-bottom:1px solid #eef0f3}
.files form{margin:0}.unread{font-weight:700}
.btn.sm,button.sm{padding:3px 10px;font-size:.9rem}
.qr{display:flex;justify-content:center;padding:8px}.qr svg{max-width:240px;height:auto}
code{font-family:ui-monospace,Menlo,Consolas,monospace;font-size:1.05em;letter-spacing:.04em}
ol.codes{columns:2;list-style:none;margin:0 0 16px;padding:16px 24px}ol.codes li{padding:4px 0}
.card.link{text-decoration:none;color:inherit}
`
  .trim()
  .replace(/\n/g, '');

export const esc = (s: unknown) => String(s ?? '').replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g, '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;');

export type Ctx = { user?: { username: string; role: string }; csrf?: string; nav?: readonly Entity[]; active?: string; unread?: number; admin?: boolean; flash?: { text: string; bad?: boolean } };

export function layout(spec: NormalizedSpec, title: string, body: string, c: Ctx = {}): string {
  const nav = c.user
    ? `<header class="top"><a class="brand" href="/app">${esc(spec.name)}</a><nav class="nav" aria-label="メイン">${(c.nav ?? []).map((e) => `<a href="/app/${e.name}"${c.active === e.name ? ' aria-current="page"' : ''}>${esc(e.label)}</a>`).join('')}</nav>${c.admin ? `<a href="/app/users"${c.active === '_users' ? ' aria-current="page"' : ''}>ユーザー</a>` : ''}<a href="/app/notifications"${c.active === '_notifications' ? ' aria-current="page"' : ''}>通知${c.unread ? `<span class="badge" aria-label="未読 ${c.unread} 件">${c.unread}</span>` : ''}</a><form method="post" action="/logout"><span>${esc(c.user.username)}（${esc(c.user.role)}）</span><a href="/app/mfa"${c.active === '_mfa' ? ' aria-current="page"' : ''}>多要素認証</a><a href="/app/password"${c.active === '_password' ? ' aria-current="page"' : ''}>パスワード変更</a><input type="hidden" name="_csrf" value="${esc(c.csrf)}"><button type="submit">ログアウト</button></form></header>`
    : '';
  return `<!doctype html>\n<html lang="ja"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex"><title>${esc(title)} | ${esc(spec.name)}</title><link rel="stylesheet" href="/assets/app.css"></head><body>${nav}<main>${c.flash ? `<div class="flash${c.flash.bad ? ' bad' : ''}" role="status">${esc(c.flash.text)}</div>` : ''}${body}</main></body></html>`;
}

export const loginPage = (spec: NormalizedSpec, error?: string, o: { canReset?: boolean; notice?: string } = {}) =>
  layout(spec, 'ログイン', `<div class="login card"><h1>${esc(spec.name)}</h1>${o.notice ? `<div class="flash" role="status">${esc(o.notice)}</div>` : ''}${error ? `<p class="err" role="alert">${esc(error)}</p>` : ''}<form method="post" action="/login" class="edit"><div><label for="u">ユーザー名</label><input id="u" name="username" type="text" autocomplete="username" required autofocus></div><div><label for="p">パスワード</label><input id="p" name="password" type="password" autocomplete="current-password" required></div><button type="submit">ログイン</button></form>${o.canReset ? '<p><a href="/forgot">パスワードを忘れた方</a></p>' : ''}</div>`);

export const dashboard = (spec: NormalizedSpec, c: Ctx, counts: Record<string, number>) =>
  layout(spec, 'ホーム', `<h1>ホーム</h1><div class="cards">${(c.nav ?? []).map((e) => `<a class="card link" href="/app/${e.name}"><div class="muted">${esc(e.label)}</div><div class="n">${counts[e.name] ?? 0}</div></a>`).join('')}</div>`, c);

export type RefLabels = Record<string, Map<number, string>>;
const cell = (f: Field, v: unknown, refs: RefLabels) => {
  if (v === null || v === undefined) return '';
  if (f.type === 'bool') return v ? 'はい' : 'いいえ';
  if (f.type === 'ref') return esc(refs[f.name]?.get(Number(v)) ?? `#${v}`);
  const s = String(v);
  return esc(f.type === 'longtext' && s.length > 60 ? `${s.slice(0, 60)}…` : s);
};
export type ListData = { rows: readonly Record<string, unknown>[]; total: number; page: number; limit: number; q: string; sort: string; order: 'asc' | 'desc'; refs: RefLabels; canCreate: boolean; canUpdate: boolean; canExport: boolean };
export function listPage(spec: NormalizedSpec, e: Entity, c: Ctx, d: ListData): string {
  const qs = (o: Record<string, string | number>) => `?${new URLSearchParams(Object.entries({ q: d.q, sort: d.sort, order: d.order, page: d.page, ...o }).filter(([, v]) => v !== '' && v !== undefined).map(([k, v]) => [k, String(v)])).toString()}`;
  const cols = [{ key: 'id', label: 'ID' }, ...e.fields.filter((f) => f.type !== 'longtext').map((f) => ({ key: f.name, label: f.label ?? f.name })), { key: 'updated_at', label: '更新' }];
  const head = cols.map((col) => `<th scope="col"${d.sort === col.key ? ` aria-sort="${d.order === 'asc' ? 'ascending' : 'descending'}"` : ''}><a href="/app/${e.name}${qs({ sort: col.key, order: d.sort === col.key && d.order === 'asc' ? 'desc' : 'asc', page: 1 })}">${esc(col.label)}${d.sort === col.key ? (d.order === 'asc' ? ' ▲' : ' ▼') : ''}</a></th>`).join('');
  const body = d.rows
    .map((r) => `<tr>${cols.map((col, i) => `<td>${i === 0 ? `<a href="/app/${e.name}/${r.id}">${esc(r.id)}</a>` : col.key === 'updated_at' ? esc(String(r.updated_at).slice(0, 16).replace('T', ' ')) : cell(e.fields.find((f) => f.name === col.key)!, r[col.key], d.refs)}</td>`).join('')}</tr>`)
    .join('');
  const pages = Math.max(1, Math.ceil(d.total / d.limit));
  return layout(
    spec,
    e.label ?? e.name,
    `<h1>${esc(e.label)}</h1><div class="bar"><form method="get" action="/app/${e.name}"><input type="text" name="q" value="${esc(d.q)}" placeholder="検索" aria-label="検索"><button type="submit" class="ghost">検索</button></form>${d.canCreate ? `<a class="btn" href="/app/${e.name}/new">新規作成</a>` : ''}${d.canExport ? `<a class="btn ghost" href="/api/${e.name}/export.csv${d.q ? `?q=${encodeURIComponent(d.q)}` : ''}">CSV</a>` : ''}</div><div class="table-wrap"><table><thead><tr>${head}</tr></thead><tbody>${body || `<tr><td colspan="${cols.length}" class="muted">データがありません</td></tr>`}</tbody></table></div><div class="pager"><span class="muted">${d.total} 件</span>${d.page > 1 ? `<a href="/app/${e.name}${qs({ page: d.page - 1 })}">前へ</a>` : ''}<span>${d.page} / ${pages}</span>${d.page < pages ? `<a href="/app/${e.name}${qs({ page: d.page + 1 })}">次へ</a>` : ''}</div>`,
    { ...c, active: e.name },
  );
}

export type AttachmentInfo = { id: number; filename: string; size: number; uploaded_by: string; created_at: string };
export type WorkflowView = {
  field: string;
  state: string;
  locked: boolean;
  transitions: readonly { name: string; label: string; comment: 'none' | 'optional' | 'required'; approvals: number }[];
  history: readonly { transition: string; from_state: string; to_state: string; actor: string; comment: string | null; at: string }[];
  pending: readonly { transition: string; label: string; users: readonly string[]; need: number }[];
};
export type FormData2 = { locked?: boolean; attachments?: { list: readonly AttachmentInfo[]; canChange: boolean; maxBytes: number; extensions: readonly string[] }; workflow?: WorkflowView; values: Record<string, unknown>; errors: Record<string, string>; id?: number; revision?: number; refOptions: Record<string, readonly { id: number; label: string }[]>; canUpdate: boolean; canDelete: boolean; message?: string };
export function formPage(spec: NormalizedSpec, e: Entity, c: Ctx, d: FormData2): string {
  const editing = d.id !== undefined;
  const input = (f: Field) => {
    const id = `f-${f.name}`;
    const v = d.values[f.name];
    const dis = editing && (!d.canUpdate || d.locked) ? ' disabled' : '';
    const req = f.required ? ' required' : '';
    const err = d.errors[f.name] ? `<p class="err" id="${id}-e" role="alert">${esc(d.errors[f.name])}</p>` : '';
    const aria = d.errors[f.name] ? ` aria-invalid="true" aria-describedby="${id}-e"` : '';
    const label = `<label for="${id}">${esc(f.label)}${f.required ? '<small>必須</small>' : ''}</label>`;
    let control: string;
    if (f.type === 'longtext') control = `<textarea id="${id}" name="${f.name}"${req}${dis}${aria}>${esc(v)}</textarea>`;
    else if (f.type === 'bool') return `<div><label><input type="checkbox" name="${f.name}" value="true"${v ? ' checked' : ''}${dis}> ${esc(f.label)}</label>${err}</div>`;
    else if (f.type === 'enum' && d.workflow?.field === f.name) control = `<select id="${id}" disabled aria-describedby="${id}-n"><option>${esc(d.workflow.state)}</option></select><p class="muted" id="${id}-n">状態は下の承認フローの操作でだけ変わります</p>`;
    else if (f.type === 'enum') control = `<select id="${id}" name="${f.name}"${req}${dis}${aria}><option value=""></option>${f.options!.map((o) => `<option${o === v ? ' selected' : ''}>${esc(o)}</option>`).join('')}</select>`;
    else if (f.type === 'ref') control = `<select id="${id}" name="${f.name}"${req}${dis}${aria}><option value=""></option>${(d.refOptions[f.name] ?? []).map((o) => `<option value="${o.id}"${String(o.id) === String(v) ? ' selected' : ''}>${esc(o.label)}</option>`).join('')}</select>`;
    else {
      const type = f.type === 'int' || f.type === 'number' ? 'number' : f.type === 'date' ? 'date' : f.type === 'email' ? 'email' : 'text';
      const attrs = `${f.type === 'int' ? ' step="1"' : f.type === 'number' ? ' step="any"' : ''}${f.min !== undefined && type === 'number' ? ` min="${f.min}"` : ''}${f.max !== undefined && type === 'number' ? ` max="${f.max}"` : ''}`;
      control = `<input id="${id}" name="${f.name}" type="${type}" value="${esc(v)}"${attrs}${req}${dis}${aria}>`;
    }
    return `<div>${label}${control}${err}</div>`;
  };
  const action = editing ? `/app/${e.name}/${d.id}` : `/app/${e.name}`;
  const submit = !editing || d.canUpdate ? '<button type="submit">保存</button>' : '';
  const del = editing && d.canDelete ? `<form method="post" action="/app/${e.name}/${d.id}/delete" class="edit"><input type="hidden" name="_csrf" value="${esc(c.csrf)}"><input type="hidden" name="revision" value="${d.revision}"><button type="submit" class="danger">削除</button></form>` : '';
  const ymd = (t: string) => esc(t.slice(0, 16).replace('T', ' '));
  const wf = d.workflow;
  const wfPanel = wf && editing
    ? `<section class="panel card" aria-labelledby="wf-h"><h2 id="wf-h">承認フロー</h2><p>状態: <span class="state${wf.locked ? ' locked' : ''}">${esc(wf.state)}</span>${wf.locked ? ' <span class="muted">（確定済み・変更できません）</span>' : ''}</p>${wf.pending.map((p) => `<p class="muted">${esc(p.label)}: ${p.users.length} / ${p.need} 人が実行済み（${esc(p.users.join('、'))}）</p>`).join('')}${wf.transitions
        .map((t) => `<form method="post" action="/app/${e.name}/${d.id}/transitions/${t.name}" class="steps-form"><input type="hidden" name="_csrf" value="${esc(c.csrf)}"><input type="hidden" name="revision" value="${d.revision}">${t.comment !== 'none' ? `<label for="c-${t.name}">コメント${t.comment === 'required' ? '<small>必須</small>' : ''}</label><textarea id="c-${t.name}" name="comment" maxlength="1000"${t.comment === 'required' ? ' required' : ''}></textarea>` : ''}<div><button type="submit">${esc(t.label)}${t.approvals > 1 ? `（${t.approvals} 人の承認が必要）` : ''}</button></div></form>`)
        .join('')}<h3>履歴</h3>${wf.history.length ? `<ol class="hist">${wf.history.map((h) => `<li>${esc(h.transition)}: ${esc(h.from_state)} → ${esc(h.to_state)}<br><small>${esc(h.actor)} ・ ${ymd(h.at)}</small>${h.comment ? `<br>${esc(h.comment)}` : ''}</li>`).join('')}</ol>` : '<p class="muted">まだありません</p>'}</section>`
    : '';
  const at = d.attachments;
  const kb = (n: number) => (n >= 1_000_000 ? `${(n / 1_000_000).toFixed(1)}MB` : `${Math.max(1, Math.round(n / 1000))}KB`);
  const attPanel = at && editing
    ? `<section class="panel card" aria-labelledby="at-h"><h2 id="at-h">添付ファイル</h2>${at.list.length ? `<ul class="files">${at.list.map((f) => `<li><a href="/app/${e.name}/${d.id}/files/${f.id}">${esc(f.filename)}</a><span class="muted">${kb(f.size)} ・ ${esc(f.uploaded_by)} ・ ${ymd(f.created_at)}</span>${at.canChange ? `<form method="post" action="/app/${e.name}/${d.id}/files/${f.id}/delete"><input type="hidden" name="_csrf" value="${esc(c.csrf)}"><button type="submit" class="danger sm">削除</button></form>` : ''}</li>`).join('')}</ul>` : '<p class="muted">添付はありません</p>'}${at.canChange ? `<form method="post" action="/app/${e.name}/${d.id}/files" enctype="multipart/form-data" class="edit"><input type="hidden" name="_csrf" value="${esc(c.csrf)}"><div><label for="file">ファイルを選ぶ</label><input id="file" type="file" name="file" required accept="${at.extensions.map((x) => `.${x}`).join(',')}"><p class="muted">${esc(at.extensions.join(' / '))}・1 ファイル ${kb(at.maxBytes)} まで</p></div><div><button type="submit">添付する</button></div></form>` : ''}</section>`
    : '';
  return layout(
    spec,
    `${e.label}${editing ? `（ID ${d.id}）` : ' 新規'}`,
    `<h1>${esc(e.label)}${editing ? `（ID ${d.id}）` : ' 新規作成'}</h1>${d.message ? `<p class="err" role="alert">${esc(d.message)}</p>` : ''}<form method="post" action="${action}" class="edit"><input type="hidden" name="_csrf" value="${esc(c.csrf)}">${editing ? `<input type="hidden" name="revision" value="${d.revision}">` : ''}${e.fields.map(input).join('')}<div class="actions">${submit}<a class="btn ghost" href="/app/${e.name}">一覧へ戻る</a></div></form>${wfPanel}${attPanel}${del}`,
    { ...c, active: e.name },
  );
}

export type NotificationRow = { id: number; message: string; link: string; read_at: string | null; created_at: string };
export function notificationsPage(spec: NormalizedSpec, c: Ctx, items: readonly NotificationRow[]): string {
  return layout(
    spec,
    '通知',
    `<h1>通知</h1>${c.unread ? `<form method="post" action="/app/notifications/read" class="bar"><input type="hidden" name="_csrf" value="${esc(c.csrf)}"><button type="submit" class="ghost">すべて既読にする</button></form>` : ''}${items.length ? `<ul class="hist card">${items.map((n) => `<li class="${n.read_at ? '' : 'unread'}"><a href="${esc(n.link)}">${esc(n.message)}</a><br><small>${esc(n.created_at.slice(0, 16).replace('T', ' '))}${n.read_at ? '' : ' ・ 未読'}</small></li>`).join('')}</ul>` : '<p class="muted">通知はありません</p>'}`,
    { ...c, active: '_notifications' },
  );
}
export const errorPage = (spec: NormalizedSpec, c: Ctx, message: string, back: string) => layout(spec, 'エラー', `<h1>${esc(message)}</h1><p><a href="${esc(back)}">戻る</a></p>`, c);

const pwField = (id: string, name: string, label: string, err?: string, autocomplete = 'new-password', required = true) =>
  `<div><label for="${id}">${esc(label)}${required ? '<small>必須</small>' : ''}</label><input id="${id}" name="${name}" type="password" autocomplete="${autocomplete}"${required ? ' required' : ''} minlength="10" maxlength="200"${err ? ` aria-invalid="true" aria-describedby="${id}-e"` : ''}>${err ? `<p class="err" id="${id}-e" role="alert">${esc(err)}</p>` : ''}</div>`;
const RULE = '<p class="muted">10 文字以上。ユーザー名と同じ・よくある文字列・同じ文字の繰り返しは使えません。</p>';

export const forgotPage = (spec: NormalizedSpec, sent = false) =>
  layout(spec, 'パスワードの再設定', `<div class="login card"><h1>パスワードの再設定</h1>${sent ? '<div class="flash" role="status">登録されている場合は、再設定の手順をメールでお送りしました。メールが届かないときは、管理者へご連絡ください。</div><p><a href="/login">ログインへ戻る</a></p>' : '<form method="post" action="/forgot" class="edit"><div><label for="i">ユーザー名またはメールアドレス</label><input id="i" name="identifier" type="text" required maxlength="254" autocomplete="username" autofocus></div><button type="submit">再設定のメールを送る</button></form><p><a href="/login">ログインへ戻る</a></p>'}</div>`);

export const resetPage = (spec: NormalizedSpec, o: { token?: string; error?: string; fieldError?: string; done?: boolean }) =>
  layout(
    spec,
    'パスワードの設定',
    `<div class="login card"><h1>パスワードの設定</h1>${o.done ? '<div class="flash" role="status">パスワードを設定しました。新しいパスワードでログインしてください。</div><p><a class="btn" href="/login">ログインへ</a></p>' : o.token ? `${o.error ? `<p class="err" role="alert">${esc(o.error)}</p>` : ''}<form method="post" action="/reset" class="edit"><input type="hidden" name="token" value="${esc(o.token)}">${pwField('np', 'password', '新しいパスワード', o.fieldError)}${RULE}<button type="submit">設定する</button></form>` : `<p class="err" role="alert">${esc(o.error ?? 'リンクが無効か、期限が切れています。')}</p><p><a href="/forgot">もう一度、再設定を申し込む</a></p>`}</div>`,
  );

export const passwordPage = (spec: NormalizedSpec, c: Ctx, o: { forced?: boolean; errors?: Record<string, string>; done?: boolean }) =>
  layout(
    spec,
    'パスワード変更',
    `<h1>パスワード変更</h1>${o.forced ? '<div class="flash bad" role="alert">続けるには、新しいパスワードに変更してください。</div>' : ''}${o.done ? '<div class="flash" role="status">パスワードを変更しました。ほかの端末のログインは解除されました。</div>' : ''}<form method="post" action="/app/password" class="edit"><input type="hidden" name="_csrf" value="${esc(c.csrf)}">${pwField('cp', 'current', '現在のパスワード', o.errors?.current, 'current-password')}${pwField('np', 'password', '新しいパスワード', o.errors?.password)}${RULE}<div class="actions"><button type="submit">変更する</button></div></form>`,
    { ...c, active: '_password' },
  );

export type UserRow = { id: number; username: string; role: string; email: string | null; active: boolean; must_change: boolean; created_at: string; mfa?: boolean };
export const usersPage = (spec: NormalizedSpec, c: Ctx, users: readonly UserRow[]) => {
  const label = (r: string) => spec.roles.find((x) => x.name === r)?.label ?? r;
  return layout(
    spec,
    'ユーザー',
    `<h1>ユーザー</h1><div class="bar"><a class="btn" href="/app/users/new">ユーザーを追加</a></div><div class="table-wrap"><table><thead><tr><th scope="col">ユーザー名</th><th scope="col">役割</th><th scope="col">メール</th><th scope="col">状態</th><th scope="col">多要素認証</th><th scope="col">登録</th></tr></thead><tbody>${users.map((u) => `<tr><td><a href="/app/users/${u.id}">${esc(u.username)}</a></td><td>${esc(label(u.role))}</td><td>${esc(u.email ?? '')}</td><td>${u.active ? '有効' : '無効'}${u.must_change ? '（要パスワード変更）' : ''}</td><td>${u.mfa ? '有効' : '—'}</td><td>${esc(u.created_at.slice(0, 10))}</td></tr>`).join('')}</tbody></table></div>`,
    { ...c, active: '_users' },
  );
};

export type UserForm = { mfa?: boolean; user?: UserRow; values: Record<string, string>; errors: Record<string, string>; canMail: boolean; self: boolean; message?: string; done?: string };
export function userFormPage(spec: NormalizedSpec, c: Ctx, d: UserForm): string {
  const u = d.user;
  const csrf = `<input type="hidden" name="_csrf" value="${esc(c.csrf)}">`;
  const err = (k: string) => (d.errors[k] ? `<p class="err" id="u-${k}-e" role="alert">${esc(d.errors[k])}</p>` : '');
  const aria = (k: string) => (d.errors[k] ? ` aria-invalid="true" aria-describedby="u-${k}-e"` : '');
  const roleSel = `<select id="u-role" name="role" required${aria('role')}${d.self ? ' disabled' : ''}>${u ? '' : '<option value=""></option>'}${spec.roles.map((r) => `<option value="${esc(r.name)}"${(d.values.role ?? u?.role) === r.name ? ' selected' : ''}>${esc(r.label ?? r.name)}</option>`).join('')}</select>`;
  const main = `<form method="post" action="${u ? `/app/users/${u.id}` : '/app/users'}" class="edit">${csrf}${u ? `<div><span class="muted">ユーザー名</span><br><strong>${esc(u.username)}</strong></div>` : `<div><label for="u-username">ユーザー名<small>必須</small></label><input id="u-username" name="username" type="text" required maxlength="64" autocomplete="off" value="${esc(d.values.username)}"${aria('username')}>${err('username')}</div>`}<div><label for="u-role">役割<small>必須</small></label>${roleSel}${d.self ? '<p class="muted">自分自身の役割は変更できません</p>' : ''}${err('role')}</div><div><label for="u-email">メールアドレス</label><input id="u-email" name="email" type="email" maxlength="254" autocomplete="off" value="${esc(d.values.email ?? u?.email)}"${aria('email')}>${err('email')}</div>${u ? `<div><label><input type="checkbox" name="active" value="true"${(d.values.active ?? (u.active ? 'true' : '')) ? ' checked' : ''}${d.self ? ' disabled' : ''}> 有効（外すとログインできなくなり、いまのログインも解除されます）</label>${err('active')}</div>` : `<div>${pwField('u-password', 'password', '初期パスワード', d.errors.password, 'new-password', false)}${RULE}<p class="muted">本人は最初のログインで、パスワードの変更を求められます。</p></div>${d.canMail ? '<div><label><input type="checkbox" name="invite" value="true"> 初期パスワードを設定せず、招待メールを送る（メールアドレスが必要）</label></div>' : ''}`}<div class="actions"><button type="submit">${u ? '保存' : '追加'}</button><a class="btn ghost" href="/app/users">一覧へ戻る</a></div></form>`;
  const extra = u
    ? `<section class="panel card" aria-labelledby="pw-h"><h2 id="pw-h">パスワード</h2>${d.done ? `<div class="flash" role="status">${esc(d.done)}</div>` : ''}${d.self ? '<p class="muted">自分のパスワードは「パスワード変更」から変更してください。</p>' : `<form method="post" action="/app/users/${u.id}/password" class="edit">${csrf}${pwField('t-password', 'password', '一時パスワード', d.errors.tpassword)}${RULE}<div><label><input type="checkbox" name="must_change" value="true" checked> 次のログインでパスワードの変更を求める</label></div><div><button type="submit">一時パスワードを設定</button></div><p class="muted">設定すると、このユーザーのログインはすべて解除されます。</p></form>`}${d.canMail && u.email && u.active ? `<form method="post" action="/app/users/${u.id}/send-reset" class="edit">${csrf}<div><button type="submit" class="ghost">再設定のメールを送る</button></div></form>` : ''}</section><section class="panel card" aria-labelledby="mfa-h"><h2 id="mfa-h">多要素認証</h2><p>状態: ${d.mfa ? '<span class="state">有効</span>' : '<span class="muted">未登録</span>'}</p>${d.mfa && !d.self ? `<form method="post" action="/app/users/${u.id}/mfa-reset" class="edit">${csrf}<p class="muted">端末をなくしたときなどに、登録を取り消します。本人は次のログインで、再登録を求められる場合があります（必須の役割の場合）。このユーザーのログインはすべて解除されます。</p><div><button type="submit" class="danger">多要素認証をリセット</button></div></form>` : ''}${d.self && d.mfa ? '<p class="muted">自分の多要素認証は「多要素認証」の画面で、パスワードとコードを確認して無効にします。</p>' : ''}</section>`
    : '';
  return layout(spec, u ? `ユーザー ${u.username}` : 'ユーザーを追加', `<h1>${u ? `ユーザー: ${esc(u.username)}` : 'ユーザーを追加'}</h1>${d.message ? `<p class="err" role="alert">${esc(d.message)}</p>` : ''}${main}${extra}`, { ...c, active: '_users' });
}

const codeInput = (id: string, name: string, label: string, err?: string, help = '') =>
  `<div><label for="${id}">${esc(label)}<small>必須</small></label><input id="${id}" name="${name}" type="text" inputmode="text" autocomplete="one-time-code" required maxlength="32" spellcheck="false" autocapitalize="off"${err ? ` aria-invalid="true" aria-describedby="${id}-e"` : ''}>${help}${err ? `<p class="err" id="${id}-e" role="alert">${esc(err)}</p>` : ''}</div>`;

export const loginMfaPage = (spec: NormalizedSpec, csrf: string, error?: string) =>
  layout(
    spec,
    '多要素認証',
    `<div class="login card"><h1>多要素認証</h1><p>認証アプリに表示されている 6 桁のコードを入力してください。</p>${error ? `<p class="err" role="alert">${esc(error)}</p>` : ''}<form method="post" action="/login/mfa" class="edit"><input type="hidden" name="_csrf" value="${esc(csrf)}"><div><label for="code">認証コード</label><input id="code" name="code" type="text" inputmode="text" autocomplete="one-time-code" required maxlength="32" spellcheck="false" autocapitalize="off" autofocus><p class="muted">端末が使えないときは、リカバリーコード（xxxxx-xxxxx）を入力できます（1 回だけ使えます）。</p></div><button type="submit">確認</button></form><form method="post" action="/logout"><input type="hidden" name="_csrf" value="${esc(csrf)}"><p><button type="submit" class="ghost">最初からやり直す</button></p></form></div>`,
  );

export type MfaView = { enabled: boolean; pending_enrollment: boolean; recovery_remaining: number; required: boolean; forced: boolean; errors?: Record<string, string>; notice?: string };
export const mfaPage = (spec: NormalizedSpec, c: Ctx, d: MfaView) => {
  const csrf = `<input type="hidden" name="_csrf" value="${esc(c.csrf)}">`;
  const e = d.errors ?? {};
  const pw = (id: string, key: string) => `<div><label for="${id}">パスワード<small>必須</small></label><input id="${id}" name="password" type="password" autocomplete="current-password" required maxlength="200"${e[key] ? ` aria-invalid="true" aria-describedby="${id}-e"` : ''}>${e[key] ? `<p class="err" id="${id}-e" role="alert">${esc(e[key]!)}</p>` : ''}</div>`;
  const body = d.enabled
    ? `<p>状態: <span class="state">有効</span></p><p class="muted">リカバリーコードの残り: ${d.recovery_remaining} 個${d.recovery_remaining <= 3 ? '（少なくなっています。新しく作り直してください）' : ''}</p><section class="panel card" aria-labelledby="rc-h"><h2 id="rc-h">リカバリーコードを作り直す</h2><form method="post" action="/app/mfa/recovery-codes" class="edit">${csrf}${pw('r-pw', 'r_password')}${codeInput('r-code', 'code', '認証コード', e.r_code)}<p class="muted">古いリカバリーコードはすべて使えなくなります。</p><div><button type="submit">新しいコードを作る</button></div></form></section>${d.required ? '<p class="muted">この役割では多要素認証を無効にできません。</p>' : `<section class="panel card" aria-labelledby="dis-h"><h2 id="dis-h">無効にする</h2><form method="post" action="/app/mfa/disable" class="edit">${csrf}${pw('d-pw', 'd_password')}${codeInput('d-code', 'code', '認証コード', e.d_code)}<p class="muted">無効にすると、ほかの端末のログインは解除されます。</p><div><button type="submit" class="danger">多要素認証を無効にする</button></div></form></section>`}`
    : `<p>状態: <span class="muted">未登録</span></p><p>認証アプリ（Google Authenticator・Microsoft Authenticator・1Password など）を使って、ログイン時にもう 1 つの確認を行います。</p><form method="post" action="/app/mfa/enroll" class="edit">${csrf}${pw('e-pw', 'password')}<div><button type="submit">設定を始める</button></div></form>${d.pending_enrollment ? '<p><a href="/app/mfa/enroll">登録の途中のものを続ける</a></p>' : ''}`;
  return layout(spec, '多要素認証', `<h1>多要素認証</h1>${d.forced ? '<div class="flash bad" role="alert">この役割では、多要素認証の登録が必要です。登録するまで、ほかの画面は使えません。</div>' : ''}${d.notice ? `<div class="flash" role="status">${esc(d.notice)}</div>` : ''}${body}`, { ...c, active: '_mfa' });
};

export const mfaEnrollPage = (spec: NormalizedSpec, c: Ctx, d: { secret: string; uri: string; svg: string; error?: string }) =>
  layout(
    spec,
    '多要素認証の登録',
    `<h1>多要素認証の登録</h1><ol><li>認証アプリで、この QR コードを読み取ります。</li><li>読み取れないときは、アプリに「セットアップキー」を手入力します（時間ベース）。</li><li>アプリに表示された 6 桁のコードを入力して、登録を完了します。</li></ol><div class="card"><div class="qr">${d.svg}</div><p>セットアップキー: <code>${esc(d.secret)}</code></p><p><a href="${esc(d.uri)}">この端末の認証アプリで開く</a></p></div><form method="post" action="/app/mfa/confirm" class="edit">${csrf(c)}${codeInput('c-code', 'code', '認証コード（6 桁）', d.error)}<div class="actions"><button type="submit">登録を完了する</button><a class="btn ghost" href="/app/mfa">やめる</a></div></form>`,
    { ...c, active: '_mfa' },
  );
const csrf = (c: Ctx) => `<input type="hidden" name="_csrf" value="${esc(c.csrf)}">`;

export const recoveryPage = (spec: NormalizedSpec, c: Ctx, codes: readonly string[]) =>
  layout(
    spec,
    'リカバリーコード',
    `<h1>リカバリーコード</h1><div class="flash bad" role="alert">この画面は一度しか表示されません。印刷するか、パスワード管理ツールなど安全な場所に保存してください。</div><p>認証アプリの端末が使えないときに、1 つのコードを 1 回だけ使ってログインできます。</p><ol class="codes card">${codes.map((x) => `<li><code>${esc(x)}</code></li>`).join('')}</ol><p><a class="btn" href="/app/mfa">保存しました</a></p>`,
    { ...c, active: '_mfa' },
  );
