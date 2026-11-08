# used-car-portal(中古車情報ポータル)

エンゲージの「業務委託 フロントエンド(React/TypeScript)」(案件紹介の窓口。案件例に中古車情報サイト)をもとにした、12 本目のダミー案件。**API とテスト**まで(React 画面は未作成)。
経緯・要件対応表・見積・見つかった不足は [docs/案件概要.md](docs/案件概要.md)。

- 車両・写真・検索・お気に入り・問い合わせ: `src/portal.ts`(車両の状態遷移 `vehicleFlow` は `src/lib/stateMachine.ts` の定義)
- API と認証の振り分け: `src/app.ts`
- 検索条件の定義: `SEARCH_SPEC`(`src/portal.ts`)。組み立ては `src/lib/facetSearch.ts`

## 動かす

```bash
npm ci
npm test         # 29 件
npm run build && JWT_SECRET=$(openssl rand -hex 24) ADMIN_EMAIL=admin@example.com ADMIN_PASSWORD='長いパスワード' node dist/server.js
```

## 使い方(API の流れ)
1. 運営: `POST /api/dealers`(販売店)→ `POST /api/users`(`role: "dealer"`, `dealerId`)
2. 販売店: `POST /api/vehicles` → `POST /api/vehicles/:id/photos`(`Content-Type: image/jpeg`、本文は画像のバイト列)→ `POST /api/vehicles/:id/publish`
3. 誰でも: `GET /api/search?maker=toyota&price_max=1500000&hybrid=1&q=ぷりうす&sort=price&page=1`(結果とファセット件数)、`GET /api/vehicles/:id`、`GET /photos/:id`
4. 会員(自己登録 `POST /api/auth/register`): `PUT /api/favorites/:id`、`POST /api/vehicles/:id/inquiries`
5. 運営: `POST /api/admin/vehicles/:id/hide|unhide`

## 未実装・制約
- 画面、メール通知(問い合わせの転送)、通報、ローン・下取りシミュレーション、車検証の読み取りは未実装
- キーワード検索は LIKE の部分一致(数万件まで)。それ以上は FTS(SQLite の FTS5 trigram など)や検索エンジンへ
- 写真は DB の BLOB(小規模向け)。本番はオブジェクトストレージ + CDN
