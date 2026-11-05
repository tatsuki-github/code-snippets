# kintai-hub（通し検証用のダミー案件 その3: 実在の見積依頼をもとにした勤怠・書類配布システム）

案件の出典・要件の読み取り・見積は [docs/案件概要.md](docs/案件概要.md)。code-snippets の MCP から取得したスニペットで組み立てています（取得した版は `snippet-usage.json`）。

```bash
# リポジトリ直下で
npm ci && npm run build
cd examples/kintai-hub
npm run fetch:snippets
npm ci
npm run typecheck && npm test   # 勤怠計算 14 件 + 統合テスト 17 件（2,000 人規模を含む）
npm run build
```

必須の環境変数: `JWT_SECRET`（32文字以上）、`PIN_PEPPER`（32文字以上。社員の暗証番号の保存に使う秘密。DB とは別に管理し、紛失すると全員の暗証番号を再発行することになる）。初回管理者: `ADMIN_EMAIL` / `ADMIN_PASSWORD`。保存先: `DATABASE_PATH`、`DOCS_DIR`（給与明細の PDF）、`BACKUP_DIR`（毎日 03:30 JST に DB をコピー。PDF は別途バックアップ）。

## 使い方の流れ
1. 管理者が顧問先を作成（`POST /api/clients`、締め日・丸め・休憩・法定休日を設定）
2. 社員を CSV（`code,name`）で一括登録（`POST /api/clients/:id/employees/import`）。結果に**初期の暗証番号の CSV が一度だけ**含まれる
3. 社員が `/punch` で打刻。スタッフは `#/attendance` で月次を確認し、要確認（退勤漏れ等）を修正してから CSV 出力
4. 給与明細は `ACME_001_203003.pdf` の名前でアップロード → 別のスタッフが承認 → 本人だけがダウンロード
5. 給与ソフト連携は API キーを発行（顧問先に紐付け可）して `GET /api/v1/attendance`

## 確認したこと / していないこと
- 確認済み: 勤怠計算テスト 14 件、統合テスト 17 件（認証分離・PIN ロック・打刻の再送・順序違反・集計・CSV の文字コードと数式対策・打刻修正の監査・締め日・書類の誤送信防止と権限・API キー・2,000 人規模: 登録 16ms / 月次集計約 0.6 秒 / 日別 SJIS CSV 2.7MB 約 0.7 秒）、ビルド済みサーバーの実起動（登録→打刻→集計）。
- 未確認: ブラウザでの画面操作、Docker イメージのビルド、実際の給与ソフトへの CSV 取り込み、始業時刻の同時アクセス負荷（同時数百件）、社労士・給与担当による計算結果の確認。
- 既知の制約: 変形労働時間制等は未対応、SQLite 単一サーバー、ログイン失敗ロックの対象はスタッフではメール単位（メモリ内）、書類は同一サーバーのディスクに保存。
