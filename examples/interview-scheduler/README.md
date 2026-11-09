# interview-scheduler(面接の日程調整: 面接官と候補者の空き時間・前後の余裕・仮押さえ)

The Forward の「AIを活用したHR領域のフルスタック開発」(案件一覧の題名)をもとにした、43 本目のダミー案件。**API とテスト**まで(画面・カレンダー連携・通知メールは未作成)。
経緯・要件対応表・見積は [docs/案件概要.md](docs/案件概要.md)。

- 面接官・候補者・候補枠・仮押さえ・確定: `src/service.ts`
- 空き時間の計算: `src/lib/meetingSlots.ts`(MCP で取得したスニペット)

## 動かす

```bash
npm ci
npm test         # 6 件
npm run build && JWT_SECRET=$(openssl rand -hex 24) ADMIN_EMAIL=admin@example.com ADMIN_PASSWORD='長いパスワード' node dist/server.js
```

## 使い方(API の流れ)
1. `POST /api/interviewers` → `POST /api/interviewers/:id/busy`(既存の予定) / `POST /api/candidates`(都合のよい時間帯)
2. `GET /api/schedule/suggest?candidateId=1&interviewers=1,2&optional=3&durationMin=60`
3. `POST /api/interviews`(仮押さえ) → `POST /api/interviews/:id/confirm` / `cancel`

## 未実装・制約
- 画面・カレンダー(Google・Outlook)との連携・通知メール・オンライン会議の URL 発行は未実装
- 会議室などの資源・昼休み・1 日の面接数の上限は未対応(面接官を 1 人として登録すれば会議室も扱える)
- 営業時間は固定(9:00〜18:00)
