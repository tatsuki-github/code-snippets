# inspection-plan(交通インフラの定期点検: 期限管理・判定による周期の短縮・作業の平準化)

GEECHS の「交通インフラにおける点検業務自動化」(案件の例)をもとにした、55 本目のダミー案件。**API とテスト**まで(画像・センサーの取り込み・報告書・地図は未作成)。
経緯・要件対応表・見積は [docs/案件概要.md](docs/案件概要.md)。

- 点検対象・記録・状況・計画: `src/service.ts`
- 周期と平準化の計算: `src/lib/inspectionCycle.ts`(MCP で取得したスニペット)

## 動かす

```bash
npm ci
npm test         # 7 件
npm run build && JWT_SECRET=$(openssl rand -hex 24) ADMIN_EMAIL=admin@example.com ADMIN_PASSWORD='長いパスワード' node dist/server.js
```

## 使い方(API の流れ)
1. `POST /api/assets`(管理者。名前・種別・周期・次回の期限)→ `POST /api/assets/:id/inspections`(doneOn・grade A/B/C/S)
2. `GET /api/dashboard`(`asOf` で日付指定)
3. `POST /api/plans`(管理者。from・to・capacityPerDay)→ `GET /api/plans?from=&to=`、`GET /api/plans.csv`

## 未実装・制約
- 画像・センサーの取り込み・報告書・地図・担当者の割り当て(技能・移動)は未実装
- 計画は「期限の近い順の貪欲法」で、最適化ではない
- ロール: admin(対象・計画)・inspector(点検の記録)
