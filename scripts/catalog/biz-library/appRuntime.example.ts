import { createServer } from 'node:http';
import { DatabaseSync } from 'node:sqlite';
import { createApp, type AppSpec } from './appRuntime';

// 依頼ごとに変えるのは仕様だけ。データの種類・項目・役割（権限）・承認フロー・通知・添付を書く。
const spec: AppSpec = {
  name: '購買申請',
  entities: [
    { name: 'supplier', label: '仕入先', fields: [{ name: 'name', label: '仕入先名', type: 'text', required: true, unique: true }, { name: 'email', label: 'メール', type: 'email' }] },
    {
      name: 'purchase',
      label: '購入申請',
      fields: [
        { name: 'title', label: '件名', type: 'text', required: true },
        { name: 'supplier_id', label: '仕入先', type: 'ref', ref: 'supplier' },
        { name: 'amount', label: '金額（円）', type: 'int', min: 0, required: true },
        { name: 'status', label: '状態', type: 'enum', options: ['下書き', '申請中', '承認済', '却下'] },
        { name: 'memo', label: 'メモ', type: 'longtext' },
      ],
      // 見積書などの添付（pdf・画像・txt・csv・Office 文書。html・svg・実行ファイルは不可）
      attachments: { maxBytes: 5_000_000, maxFiles: 5 },
      // 状態は画面・API の更新では変わらず、遷移でだけ変わる。承認済みは確定（変更・削除・添付の変更ができない）
      workflow: {
        field: 'status',
        initial: '下書き',
        locked: ['承認済'],
        transitions: [
          { name: 'submit', label: '申請する', from: ['下書き'], to: '申請中', roles: ['staff'], comment: 'optional' },
          { name: 'approve', label: '承認する', from: ['申請中'], to: '承認済', roles: ['manager', 'director'], approvals: 2, notSelf: true }, // 別々の 2 人の承認が必要
          { name: 'reject', label: '却下する', from: ['申請中'], to: '却下', roles: ['manager', 'director'], comment: 'required' },
          { name: 'reopen', label: '下書きに戻す', from: ['却下'], to: '下書き', roles: ['staff'], comment: 'none' },
        ],
      },
      // 画面の通知（未読の数が見出しに出る）。deliver を渡すとメール・Slack へも送る
      notify: [
        { on: 'transition:submit', to: ['manager'], message: '{{actor}} が「{{title}}」（{{amount}} 円）を申請しました' },
        { on: 'transition:approve', to: ['creator'], message: '「{{title}}」が{{state}}になりました' },
        { on: 'transition:reject', to: ['creator'], message: '「{{title}}」は{{state}}です: {{comment}}' },
      ],
    },
  ],
  roles: [
    { name: 'admin', label: '管理者', can: '*' },
    { name: 'staff', label: '申請者', can: { purchase: ['read', 'create', 'update'], supplier: ['read'] } },
    { name: 'manager', label: '課長', can: { purchase: ['read'], supplier: ['read'] } }, // 読むだけ。遷移（承認・却下）は workflow の roles で許可する
    { name: 'director', label: '部長', can: { purchase: ['read'], supplier: ['read'] } },
  ],
};

const secret = process.env.APP_SECRET ?? ''; // 32 文字以上。例: openssl rand -hex 32
const app = createApp({
  spec,
  db: new DatabaseSync(process.env.DB_PATH ?? 'data.db'),
  secret,
  adminPassword: process.env.ADMIN_PASSWORD, // ユーザーが 1 人もいない初回だけ使う
  secureCookie: process.env.NODE_ENV === 'production', // HTTPS の背後で配信するとき
  // baseUrl と deliver がそろうと、「パスワードを忘れた方」の再設定と、管理者による招待メールが使える（どちらかがなければ無効）。
  // リンクは baseUrl から作る（Host ヘッダーは使わない）。https の URL を渡す。
  // 多要素認証（TOTP）。本人は /app/mfa で認証アプリを登録できる。requiredRoles の役割は、登録するまでほかの画面を使えない。
  // 端末をなくして管理者が 1 人だけのときは、サーバーで app.resetMfa('admin') を実行する。
  mfa: { requiredRoles: ['admin'], issuer: '購買申請' },
  baseUrl: process.env.BASE_URL,
  // 通知・再設定・招待の送信（メール・Slack など）。ここでは送らずに表示するだけ。投げたら失敗として記録され、再試行される。
  deliver: async (m) => {
    // password_reset / invite の link にはトークンが入っている。ログに出さない（本番では本文に入れて送るだけにする）
    const link = m.kind === 'notification' ? m.link : '（トークン入りのリンク）';
    console.log(`[${m.kind}] → ${m.to.username} <${m.to.email ?? '-'}>: ${m.subject} / ${m.body} ${link}`);
  },
});
// 利用者は管理者が画面（/app/users）から追加する（招待メール・一時パスワード）。コードから足すなら:
// app.addUser('tanaka', '10文字以上のパスワード', 'staff', 'tanaka@example.com', { mustChange: true })
setInterval(() => void app.flushOutbox().catch(console.error), 30_000); // 送信待ちを定期的に送る（cron でもよい）

// Node の http サーバーへ接続する（本体は Web 標準の Request / Response）。
createServer(async (req, res) => {
  const chunks: Buffer[] = [];
  let size = 0;
  for await (const c of req) {
    size += (c as Buffer).length;
    if (size > app.maxBodyBytes) { res.writeHead(413).end(); return; } // 添付の上限に合わせた大きさまで。超えたら読み込まずに打ち切る
    chunks.push(c as Buffer);
  }
  const host = req.headers.host ?? 'localhost';
  const headers = new Headers();
  for (const [k, v] of Object.entries(req.headers)) if (v !== undefined) headers.set(k, Array.isArray(v) ? v.join(', ') : v);
  const hasBody = !['GET', 'HEAD'].includes(req.method ?? 'GET');
  const r = await app.handle(new Request(`http://${host}${req.url ?? '/'}`, { method: req.method, headers, body: hasBody ? Buffer.concat(chunks) : undefined }));
  const out: Record<string, string> = {};
  r.headers.forEach((v, k) => { out[k] = v; });
  res.writeHead(r.status, out).end(Buffer.from(await r.arrayBuffer()));
}).listen(Number(process.env.PORT ?? 3000), '127.0.0.1'); // 外部へ出すときはリバースプロキシ（HTTPS）の背後に置く
