# condo-fees(マンション管理組合の管理費・修繕積立金: 月次請求・引落日・滞納の遅延損害金・入金の充当)

ZOOA フリーランスの「マンション組合管理システムPJにおける品質管理支援」(案件一覧の題名)をもとにした、24 本目のダミー案件。**API とテスト**まで(画面・口座振替ファイルの取り込みは未作成)。
経緯・要件対応表・見積は [docs/案件概要.md](docs/案件概要.md)。

- 請求・入金・督促・明細: `src/service.ts`
- 損害金と充当の計算: `src/lib/arrears.ts`(MCP で取得したスニペット)

## 動かす

```bash
npm ci
npm test         # 8 件
npm run build && JWT_SECRET=$(openssl rand -hex 24) ADMIN_EMAIL=admin@example.com ADMIN_PASSWORD='長いパスワード' node dist/server.js
```

## 使い方(API の流れ)
1. `POST /api/units`(住戸) → `POST /api/billing/2026-11`(月次の請求)
2. `POST /api/payments`(入金。reference は振込明細の番号) / `POST /api/dunning`(督促)
3. `GET /api/units/:id/statement?asOf=YYYY-MM-DD`(残高)、`GET /api/units/:id/statement.csv`

## 未実装・制約
- 口座振替ファイル・消込・領収書の発行・画面は未実装
- 一括の過年度の請求、解約(退去)の日割り、所有者の変更は未対応
- 督促の段階(2 回目以降)は未対応
