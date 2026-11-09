# llm-qa-lab(LLM 出力の評価: 検査・複数回の試行・信頼区間・基準との比較によるゲート)

The Forward の「AI SaaSプロダクトの品質保証・テスト自動化」と「AIサービス向けテスト自動化」(案件一覧の題名)をもとにした、41 本目のダミー案件。**API とテスト**まで(LLM の呼び出し・LLM-judge・画面・CI との接続は未作成)。
経緯・要件対応表・見積は [docs/案件概要.md](docs/案件概要.md)。

- スイート・評価・ゲート: `src/service.ts`
- 統計: `src/lib/testStats.ts`(MCP で取得したスニペット)

## 動かす

```bash
npm ci
npm test         # 7 件
npm run build && JWT_SECRET=$(openssl rand -hex 24) ADMIN_EMAIL=admin@example.com ADMIN_PASSWORD='長いパスワード' node dist/server.js
```

## 使い方(API の流れ)
1. `POST /api/suites`(問題と検査) → `POST /api/suites/:id/runs`(label と samples=問題ごとの出力)
2. `GET /api/runs/:id`(.csv は `/report.csv`) → 管理者が `POST /api/runs/:id/baseline`
3. `GET /api/runs/:id/gate`(CI で呼ぶ。pass と reasons)

## 未実装・制約
- LLM の呼び出し・LLM-judge による採点・画面・CI(GitHub Actions)との接続は未実装
- 正規表現の ReDoS は式の長さと対象の文字数の制限だけの簡易な対策(信頼できない利用者には開放しない)
- 複数の指標・多数のスイートを同時に検定するときの多重比較の補正は未対応
