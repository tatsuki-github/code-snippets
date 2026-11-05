# oyo-trainer（通し検証用のダミー案件 その4: 生成AIを使う研修アプリ）

実在の募集（YOUTRUST／Adevia の FDE 募集）にある案件例「新人オペレーター教育の応対トレーニングAI」を具体化したものです。出典・要件・見積は [docs/案件概要.md](docs/案件概要.md)。Claude の API クライアント・ストリーミング・構造化出力・RAG・個人情報マスク・費用管理・評価ハーネスなど、AI 系スニペットを MCP から取得して組み立てています。

```bash
# リポジトリ直下で
npm ci && npm run build
cd examples/oyo-trainer
npm run fetch:snippets
npm ci
npm run typecheck && npm test      # 統合テスト 17 件 + 評価ハーネス 3 件（Claude は模擬）
npm run build
```

## 費用ゼロで動かす（ダミーの Anthropic サーバー）
```bash
npm run fake:anthropic &    # :3999
JWT_SECRET=$(openssl rand -hex 32) ANTHROPIC_API_KEY=dummy ANTHROPIC_BASE_URL=http://127.0.0.1:3999 \
PRICE_INPUT_PER_MTOK=3 PRICE_OUTPUT_PER_MTOK=15 ADMIN_EMAIL=boss@example.com ADMIN_PASSWORD='change-me-please' \
node dist/server.js
```
本物のモデルで動かすときは `ANTHROPIC_API_KEY`、`CLAUDE_MODEL`、**最新の単価**（`PRICE_INPUT_PER_MTOK` / `PRICE_OUTPUT_PER_MTOK`）を指定します。採点の品質確認は `npm run eval`（本物の API を呼ぶ）。

## 設計のポイント
- 研修生の発言は `<trainee>` で囲んで「データ」として渡し、採点も `<transcript>` 内のデータとして渡す。採点結果は**引用が実在するか**・**全項目が揃っているか**を検証して再生成させ、合計点はサーバーで重みづけ計算（モデルの合計は使わない）。
- 個人情報（電話・メール・カード・マイナンバー）はマスクしてから保存・送信。システムプロンプトの漏えい（合言葉・設定文の混入）は利用者に見せず定型文に置換して記録。
- 応答生成の失敗・画面を閉じた場合は、上流の生成も止め、研修生の発言を取り消して再送できる。応答中の二重送信は期限つきロックで拒否。
- 費用は DB に記録して、利用者ごとの 1 日（JST）・全体の月間で上限を判定。単価はコードに固定しない。

## 確認したこと / していないこと
- 確認済み: 統合テスト 17 件（権限、SSE の配信、PII マスク、二重送信とロック、失敗時の取り消し、切断時の中止、設定漏えい、採点の検証と再生成、インジェクション、費用上限、レポート）、評価ハーネスの動作、ビルド済みサーバー + ダミー Anthropic サーバーでの実 HTTP のストリーミング（150ms 間隔で届くことを確認）と採点。
- **未確認（重要）**: 本物の Claude での応答・採点の品質。プロンプトは本番のモデルで `npm run eval` と人の目で調整が必要。Docker ビルド、ブラウザでの画面操作、複数人の同時利用の負荷。
- 既知の制約: 人名・住所はマスクできない（電話/メール/カード/マイナンバーのみ）、検索索引はメモリ上（再起動で再構築）、SQLite 単一サーバー、お客様役は 1 回の応答のみ（音声は対象外）。
