import { createServer } from 'node:http';
import { DatabaseSync } from 'node:sqlite';
import { createApp, type AppSpec } from './appRuntime';

// 依頼ごとに変えるのは仕様だけ。データの種類・項目・役割（権限）を書く。
const spec: AppSpec = {
  name: '在庫管理',
  entities: [
    { name: 'supplier', label: '仕入先', fields: [{ name: 'name', label: '仕入先名', type: 'text', required: true, unique: true }, { name: 'email', label: 'メール', type: 'email' }, { name: 'active', label: '取引中', type: 'bool', default: true }] },
    {
      name: 'item',
      label: '商品',
      fields: [
        { name: 'sku', label: '品番', type: 'text', required: true, unique: true, maxLength: 40 },
        { name: 'name', label: '商品名', type: 'text', required: true },
        { name: 'supplier_id', label: '仕入先', type: 'ref', ref: 'supplier' },
        { name: 'status', label: '状態', type: 'enum', options: ['販売中', '販売停止'], default: '販売中', required: true },
        { name: 'stock', label: '在庫数', type: 'int', min: 0, default: 0, required: true },
        { name: 'price', label: '単価', type: 'number', min: 0 },
        { name: 'arrival', label: '次回入荷日', type: 'date' },
        { name: 'memo', label: 'メモ', type: 'longtext' },
      ],
    },
  ],
  // 役割を省くと admin（全操作）・editor（閲覧・作成・更新）・viewer（閲覧）になる。
  roles: [
    { name: 'admin', label: '管理者', can: '*' },
    { name: 'clerk', label: '倉庫担当', can: { item: ['read', 'update'], supplier: ['read'] } },
  ],
};

const secret = process.env.APP_SECRET ?? ''; // 32 文字以上。例: openssl rand -hex 32
const app = createApp({
  spec,
  db: new DatabaseSync(process.env.DB_PATH ?? 'data.db'),
  secret,
  adminPassword: process.env.ADMIN_PASSWORD, // ユーザーが 1 人もいない初回だけ使う
  secureCookie: process.env.NODE_ENV === 'production', // HTTPS の背後で配信するとき
});
// 利用者の追加: app.addUser('tanaka', '10文字以上のパスワード', 'clerk')

// Node の http サーバーへ接続する（本体は Web 標準の Request / Response）。
createServer(async (req, res) => {
  const chunks: Buffer[] = [];
  let size = 0;
  for await (const c of req) {
    size += (c as Buffer).length;
    if (size > 1_000_000) { res.writeHead(413).end(); return; } // 大きな送信は読み込まずに打ち切る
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
