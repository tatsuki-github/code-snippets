# fukushi-billing（通し検証用のダミー案件 その5: 個人情報を扱う請求業務）

実在の見積依頼（比較ビズ 案件ID 992837、障害福祉サービス事業所向け請求業務システム）をもとにした検証用の実装です。出典・要件の読み取り・見積・注意点は [docs/案件概要.md](docs/案件概要.md)。

```bash
# リポジトリ直下で
npm ci && npm run build
cd examples/fukushi-billing
npm run fetch:snippets
npm ci
npm run typecheck && npm test      # 統合テスト 17 件（2,000 人規模を含む）
npm run build
```

必須の環境変数: `JWT_SECRET`、`PII_KEYS`（`鍵ID:base64(32バイト)` をカンマ区切り。`openssl rand -base64 32`）、`PII_ACTIVE_KEY`、`PII_INDEX_SECRET`（JWT_SECRET とは別の値）、初回管理者の `ADMIN_EMAIL` / `ADMIN_PASSWORD`。**暗号鍵を失うと利用者情報を復元できません**。DB のバックアップとは別の場所に保管してください。

## 使い方の流れ
1. 管理者が事業所（単価）を設定（`PUT /api/office`）、単位数マスタを取り込む（`POST /api/service-codes/import`）
2. 利用者を Excel / CSV で取り込む（`POST /api/recipients/import?dryRun=1` で検証 → 問題なければ `dryRun` なしで登録）
3. 月のサービス実績を登録または取り込む（`POST /api/records`, `/api/records/import`）
4. `POST /api/billing/2030-03/run` で計算 → エラー・警告（請求漏れの候補など）を確認 → **計算した人とは別の職員が** `confirm`
5. 確定後に `GET /api/billing/2030-03/export.csv`（既定 Shift_JIS）

## 確認したこと / していないこと
- 確認済み: 統合テスト 17 件（DB に平文が残らない・マスク表示・閲覧記録・暗号文の貼り替え検知・全角での検索・xlsx / Shift_JIS CSV の取り込み・先頭 0 の補正・dryRun・all-or-nothing・費用額の按分と端数・負担上限・各種エラー検出・自己確定の拒否と DB 制約・確定後の変更禁止・Shift_JIS 出力・確定の取り消し）、2,000 人 × 実績 6,000 件（取込 約0.15秒 + 0.1秒、計算 約0.03秒、出力 約0.06秒）、ビルド済みサーバー + 実際の Shift_JIS ファイルでの取り込み〜計算。
- **未確認（重要）**: 実際の制度・報酬の算定ルール・国保連の電子請求受付システムの取り込み仕様との一致（出力は汎用 CSV）。ブラウザでの画面操作、Docker ビルド、実際の Excel ファイル（事業所固有のレイアウト）での取り込み。
- 既知の制約: 氏名の部分一致検索はできない（暗号化のため。頭文字とフリガナ全体は不可、受給者証番号は完全一致）、2 要素認証なし、返戻・過誤の処理なし、SQLite 単一サーバー。
