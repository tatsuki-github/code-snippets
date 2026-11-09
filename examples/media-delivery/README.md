# media-delivery(動画・電子書籍の配信: 購入・レンタル・見放題の視聴権利と同時視聴の制限)

The Forward の「動画・電子書籍配信サイトのバックエンド開発」(案件一覧の題名)をもとにした、27 本目のダミー案件。**API とテスト**まで(動画の配信・決済・画面は未作成)。
経緯・要件対応表・見積は [docs/案件概要.md](docs/案件概要.md)。

- 作品・権利・再生・本棚: `src/service.ts`
- 権利の判定と同時視聴の枠: `src/lib/mediaAccess.ts`(MCP で取得したスニペット)

## 動かす

```bash
npm ci
npm test         # 9 件
npm run build && JWT_SECRET=$(openssl rand -hex 24) ADMIN_EMAIL=admin@example.com ADMIN_PASSWORD='長いパスワード' node dist/server.js
```

## 使い方(API の流れ)
1. 管理者が `POST /api/contents`(作品) → 視聴者が `POST /api/contents/:id/purchase`(buy/rent) か `POST /api/subscriptions`
2. `POST /api/contents/:id/play`(再生の開始と心拍) / `POST /api/playback/:id/stop`
3. `GET /api/library`、管理者: `POST /api/subscriptions/:id/renew`・`POST /api/grants/:id/refund`

## 未実装・制約
- 動画の配信(署名付き URL・DRM・CDN)・決済・画面は未実装
- 地域制限・年齢制限・ダウンロード再生・再生位置の保存は未対応
- 同時視聴の枠は 1 サーバー内の排他(複数台構成では DB の排他に頼る)
