# welfare-claims(福祉事業所向け: 提供実績・利用者負担の上限・上限額管理・月の締めと請求)

GEECHS の「福祉事業所向けSaaS型業務システム開発」(案件の例)をもとにした、51 本目のダミー案件。**API とテスト**まで(画面・国保連の請求ファイル様式は未作成)。
経緯・要件対応表・見積は [docs/案件概要.md](docs/案件概要.md)。

- 利用者・実績・請求・締め: `src/service.ts`
- 利用者負担の計算: `src/lib/copayCap.ts`(MCP で取得したスニペット)

## 動かす

```bash
npm ci
npm test         # 7 件
npm run build && JWT_SECRET=$(openssl rand -hex 24) PII_KEY=$(openssl rand -base64 32) ADMIN_EMAIL=admin@example.com ADMIN_PASSWORD='長いパスワード' node dist/server.js
```

## 使い方(API の流れ)
1. `PUT /api/settings/unit-price`、`POST /api/service-codes`、`POST /api/clients`(管理者)
2. `PUT /api/clients/:id/records`(date・code)、他事業所の負担の報告 `PUT /api/clients/:id/other-copays`
3. `GET /api/claims/2026-10`、締め `POST /api/claims/2026-10/close`、CSV `GET /api/claims/2026-10/csv`(管理者)

## 未実装・制約
- 画面・国保連の請求ファイル様式・サービス別の加算減算・実費(食費など)は未実装
- 負担上限額は例の金額(最新の告示で確認すること)
