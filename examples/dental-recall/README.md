# dental-recall(歯科医院向け: リコールの目安日・状態・連絡の管理)

GEECHS の「歯科医院向けAI活用SaaSおよび社内システムの開発」(案件の例)をもとにした、52 本目のダミー案件。**API とテスト**まで(連絡の送信・予約・画面は未作成)。
経緯・要件対応表・見積は [docs/案件概要.md](docs/案件概要.md)。

- 患者・来院・連絡・一覧: `src/service.ts`
- リコールの計算: `src/lib/recallSchedule.ts`(MCP で取得したスニペット)

## 動かす

```bash
npm ci
npm test         # 5 件
npm run build && JWT_SECRET=$(openssl rand -hex 24) ADMIN_EMAIL=admin@example.com ADMIN_PASSWORD='長いパスワード' node dist/server.js
```

## 使い方(API の流れ)
1. `POST /api/patients`(名前・電話番号・間隔)→ `POST /api/patients/:id/visits`(date・kind。次回の目安日が返る)
2. `GET /api/recalls?states=overdue,due,remind`(`asOf` で日付指定)、`GET /api/recalls/call-list.csv`
3. `POST /api/patients/:id/contacts`(date・channel)、`PUT /api/patients/:id`(optOut・intervalMonths)、`PUT /api/settings/closed-days`(管理者)

## 未実装・制約
- 連絡の送信(LINE / SMS)・文面の AI 作成・予約・電子カルテ連携・画面は未実装
- 臨時休診の入力は未対応(曜日と祝日のみ)
- ロール: admin(設定・連絡拒否の変更)・staff(患者・来院・連絡)
