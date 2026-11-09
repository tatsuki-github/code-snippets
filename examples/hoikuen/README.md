# hoikuen(保育園の保護者・保育士向けアプリ: クラス年齢と進級・おたよりの既読・写真販売)

テクフリの「React/Next//教育系アプリのフロントエンドエンジニア」(保育園向けアプリ、案件 17742)をもとにした、22 本目のダミー案件。**API とテスト**まで(画面・決済・プリントの発注は未作成)。
経緯・要件対応表・見積は [docs/案件概要.md](docs/案件概要.md)。

- 入園・進級・おたより・アルバム・注文: `src/service.ts`
- 年度とクラス年齢: `src/lib/schoolYear.ts`、写真の検査と位置情報の除去: `src/lib/imageMeta.ts`(MCP で取得したスニペット)

## 動かす

```bash
npm ci
npm test         # 7 件
npm run build && JWT_SECRET=$(openssl rand -hex 24) ADMIN_EMAIL=admin@example.com ADMIN_PASSWORD='長いパスワード' node dist/server.js
```

## 使い方(API の流れ)
1. 園(admin): `POST /api/classes`(年度・クラス年齢・名前)、`POST /api/children/:id/guardians`(保護者のひも付け)、`POST /api/years/:fy/promote`(進級)
2. 保育士(teacher): `POST /api/children`(入園。クラスは自動)、`POST /api/notices` → `GET /api/notices/:id/reads`(既読の状況)、`POST /api/albums` → `POST /api/albums/:id/photos?children=1,2`(画像の本文)
3. 保護者(guardian): `GET /api/notices` → `GET /api/notices/:id`(既読になる)、`GET /api/albums/:id/photos` → `GET /api/photos/:id`、`POST /api/orders`

## 未実装・制約
- 決済・プリントの発注・データ写真のダウンロード、プッシュ通知、画面(Next.js)は未実装
- 写真のサムネイル・透かしは未作成(画像の加工は sharp などを併用する)
