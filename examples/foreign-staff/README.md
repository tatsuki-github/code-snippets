# foreign-staff(外国人材の在留管理: 在留期限・更新の申請の時期・特例期間・通算の上限・アラート)

SOKUDAN の「食品業界向け外国人材受入れの法人営業(立ち上げメンバー)」(案件一覧の題名)をもとにした、47 本目のダミー案件。**API とテスト**まで(画面・書類の管理・通知は未作成)。
経緯・要件対応表・見積は [docs/案件概要.md](docs/案件概要.md)。

- 外国人材・申請・処分・シフト・アラート: `src/service.ts`
- 在留期間の計算: `src/lib/residencePeriod.ts`、項目暗号化: `src/lib/fieldCrypto.ts`(どちらも MCP で取得したスニペット)

## 動かす

```bash
npm ci
npm test         # 6 件
npm run build && JWT_SECRET=$(openssl rand -hex 24) ADMIN_EMAIL=admin@example.com ADMIN_PASSWORD='長いパスワード' node dist/server.js
```

## 使い方(API の流れ)
1. `POST /api/workers`(cardNo・pastPeriods) → `POST /api/workers/:id/applications` → `POST /api/workers/:id/decision`
2. `POST /api/workers/:id/shifts`(就労させてよい日だけ)、`GET /api/workers/:id/eligibility?on=...`
3. `GET /api/alerts`(.csv)。起動には `PII_KEY`(`openssl rand -base64 32`)が必要

## 未実装・制約
- 画面・書類(支援計画・届出)の管理・通知は未実装
- 特定技能 2 号・技能実習・育成就労などの上限や、在留資格の変更は未対応
- 通算は 30 日を 1 か月に繰り上げる近似。鍵のローテーションは `fieldCrypto` の機能を使う設計だが、運用手順は含めない
