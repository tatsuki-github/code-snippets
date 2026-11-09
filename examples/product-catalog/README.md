# product-catalog(BtoB 商品情報: 版の管理・承認・公開日時の予約・必須項目の確認)

ZOOA フリーランスの「【2026年11月中旬】BtoB商品情報サイトの開発業務」(案件一覧の題名)をもとにした、42 本目のダミー案件。**API とテスト**まで(画面・取引先ごとの価格・公開の実行(キャッシュ)は未作成)。
経緯・要件対応表・見積は [docs/案件概要.md](docs/案件概要.md)。

- 商品・版・承認・公開: `src/service.ts`
- 公開版の決定と予約の検証: `src/lib/contentVersions.ts`(MCP で取得したスニペット)

## 動かす

```bash
npm ci
npm test         # 7 件
npm run build && JWT_SECRET=$(openssl rand -hex 24) ADMIN_EMAIL=admin@example.com ADMIN_PASSWORD='長いパスワード' node dist/server.js
```

## 使い方(API の流れ)
1. `POST /api/products`(sku と fields) → `POST /api/products/:id/versions/1/submit`
2. 管理者(作成者以外)が `POST /api/products/:id/versions/1/approve`(publishAt)
3. `GET /api/products/:id?at=...`、`GET /api/catalog`(.csv)、`GET /api/products/:id/timeline`・`/diff?from=1&to=2`

## 未実装・制約
- 画面・取引先ごとの価格や公開範囲・公開の実行(キャッシュの無効化)は未実装
- 承認の複数段階・版を過去に戻す操作は未対応
- 画像・添付ファイルの版管理は含めない
