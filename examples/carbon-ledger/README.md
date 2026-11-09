# carbon-ledger(温室効果ガス排出量の台帳: Scope 1・2・3、出典つきの係数、削減目標、入力漏れ)

Offers の「環境への取り組みを「数字」で示せる仕組みを創る」(募集の例)をもとにした、64 本目のダミー案件。**API とテスト**まで(自動取り込み・開示様式・画面は未作成)。
経緯・要件対応表・見積は [docs/案件概要.md](docs/案件概要.md)。

- 係数・活動量・報告・締め: `src/service.ts`
- 排出量の計算: `src/lib/emissions.ts`(MCP で取得したスニペット)

## 動かす

```bash
npm ci
npm test         # 7 件
npm run build && JWT_SECRET=$(openssl rand -hex 24) ADMIN_EMAIL=admin@example.com ADMIN_PASSWORD='長いパスワード' node dist/server.js
```

## 使い方(API の流れ)
1. `POST /api/sites`・`POST /api/factors`(管理者。出典つき)
2. `POST /api/activities`(siteId・period・scope・code・amount・unit)
3. `GET /api/reports/2026`(`/csv`)、`PUT /api/years/2026/metrics`、`PUT /api/target`
4. `POST /api/years/2025/lock`(管理者)

## 未実装・制約
- 自動取り込み・開示の様式・Scope 3 の全カテゴリ・画面は未実装
- 係数の値は例(必ず最新の公表値を出典つきで登録する)
- ロール: admin(係数・締め・目標)・staff(活動量の登録)
