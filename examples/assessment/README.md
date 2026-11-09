# assessment(適性アセスメント: 招待トークンでの受検・制限時間・尺度ごとの偏差値)

The Forward の「教育・アセスメント領域の新規Webシステム開発」(案件一覧の題名)をもとにした、28 本目のダミー案件。**API とテスト**まで(画面・設問の編集画面・監視は未作成)。
経緯・要件対応表・見積は [docs/案件概要.md](docs/案件概要.md)。

- アセスメント・招待・受検・結果: `src/service.ts`
- 相対評価の計算: `src/lib/scoreNorm.ts`、採点: `src/lib/quizGrading.ts`(どちらも MCP で取得したスニペット)

## 動かす

```bash
npm ci
npm test         # 7 件
npm run build && JWT_SECRET=$(openssl rand -hex 24) ADMIN_EMAIL=admin@example.com ADMIN_PASSWORD='長いパスワード' node dist/server.js
```

## 使い方(API の流れ)
1. 管理者が `POST /api/assessments`(設問) → `POST /api/assessments/:id/invitations`(招待。トークンを受検者へ)
2. 受検者(ログインなし): `POST /api/take/:token/start` → `PUT /api/take/:token/answers` → `POST /api/take/:token/submit`
3. `GET /api/assessments/:id/report`(.csv)

## 未実装・制約
- 画面・設問の編集・受検の監視(別ウィンドウ検知など)は未実装
- 複数選択・記述式の設問、尺度ごとの配点の重みは未対応
- 標準化した母集団(過去のデータ)との比較は未対応(提出済みの受検者全体と比べる)
