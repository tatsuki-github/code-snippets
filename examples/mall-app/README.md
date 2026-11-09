# mall-app(ショッピングモールの会員アプリ: 駐車料金のお買い上げ割引・クーポン)

HiPro Tech の「大手ショッピングモール運営のアプリ構築・バックエンド開発プロジェクト」(案件 65994)をもとにした、21 本目のダミー案件。**API とテスト**まで(アプリ画面・ゲート機器との接続は未作成)。
経緯・要件対応表・見積は [docs/案件概要.md](docs/案件概要.md)。

- 駐車・レシート・精算・クーポン: `src/service.ts`
- 駐車料金: `src/lib/parkingFee.ts`、精算の再送対策: `src/lib/sqliteIdempotency.ts`(MCP で取得したスニペット)

## 動かす

```bash
npm ci
npm test         # 8 件
npm run build && JWT_SECRET=$(openssl rand -hex 24) ADMIN_EMAIL=admin@example.com ADMIN_PASSWORD='長いパスワード' node dist/server.js
```

## 使い方(API の流れ)
1. 会員: `POST /api/auth/register` → 駐車券の QR を読んで `POST /api/parking/:ticket/link` → `GET /api/parking/:ticket/quote`(いまの料金と無料時間)
2. 係員(staff): `POST /api/parking/entries`(入庫)、`POST /api/receipts`(レシートの登録)、`POST /api/parking/:ticket/exit`(精算・出庫、`Idempotency-Key` 必須)
3. クーポン: 管理者 `POST /api/coupons` → 会員 `POST /api/coupons/:id/claim` → 係員 `POST /api/coupon-claims/:id/redeem`

## 未実装・制約
- ゲート・精算機との実接続(機器のプロトコル)、決済、イベント情報・テナント情報の配信、プッシュ通知は未実装
- 料金表と無料時間の規則はコード内の定数(`TARIFF`・`PURCHASE_RULES`)。施設ごとの設定画面は未作成
