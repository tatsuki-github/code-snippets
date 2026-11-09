# training-lms(製造業向けeラーニング: 必須研修・確認テスト・修了証の有効期限)

Findy Freelance の「製造業向けeラーニングプラットフォーム」の募集をもとにした、19 本目のダミー案件。**API とテスト**まで(画面・動画配信は未作成)。
経緯・要件対応表・見積は [docs/案件概要.md](docs/案件概要.md)。

- 出題・採点・修了証・受講状況: `src/service.ts`
- 出題と採点: `src/lib/quizGrading.ts`、有効期限の月加算: `src/lib/jpHolidays.ts`(MCP で取得したスニペット)

## 動かす

```bash
npm ci
npm test         # 12 件
npm run build && JWT_SECRET=$(openssl rand -hex 24) ADMIN_EMAIL=admin@example.com ADMIN_PASSWORD='長いパスワード' node dist/server.js
```

## 使い方(API の流れ)
1. 管理者(admin): `POST /api/courses`(合格点・制限時間・受験回数・再受験の間隔・有効月数・設問)、`PUT /api/courses/:id/questions`(設問の差し替え)
2. 教育担当(manager): `POST /api/assignments`(受講者と期限)、`GET /api/reports/compliance.csv`
3. 受講者(learner): `POST /api/courses/:id/attempts` → `GET /api/attempts/:id`(再読み込み)→ `POST /api/attempts/:id/submit`、`GET /api/me/training`

## 未実装・制約
- 教材(動画・資料)の配信と視聴の記録、画面、通知(期限接近・失効)は未実装
- 修了証の PDF 出力は未実装(番号と有効期限のみ)
