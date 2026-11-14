# 業務システムの生成実行（仕様から認証・多要素認証（TOTP）・ユーザー管理・パスワード再設定・権限・DB・API・管理画面・ファイル添付・通知・承認フロー・監査ログ・CSV まで）

ID: a8453018-6239-4081-80f2-8c2c701e0c4a
Revision: 4
Fingerprint: 166ae7734e10b415d2c64a90f6bae6888c632b9be60ac7b8495d3976cbefefd1

## 用途
データの種類・項目・役割（権限）・承認フロー・通知・添付を書いた仕様から、ログイン・役割別の権限・データベース（node:sqlite）・JSON API・管理画面（検索・並び替え・ページ送り・登録・編集・削除）・楽観ロック・監査ログ・CSV 出力に加えて、ファイルの添付（拡張子と中身の照合・件数と大きさの上限・安全な配信）、通知（画面の未読 + メール / Slack 向けの送信待ちと再試行）、承認フロー（申請・承認・却下・差し戻し・複数人の承認・作成者本人の禁止・コメント・履歴・確定後の変更禁止）を備えた業務システムをそのまま動かす。さらに、ユーザー管理（管理者の画面で追加・招待メール・役割変更・無効化・一時パスワード）とパスワード再設定（本人の変更・「パスワードを忘れた方」のメールのリンク・初回ログインでの変更の強制）を備える。多要素認証（TOTP。Google Authenticator・Microsoft Authenticator・1Password などの認証アプリ。QR コードで登録・リカバリーコード 10 個・役割ごとの必須化・紛失時の管理者リセット）にも対応する。在庫・顧客・案件・予約・購買申請・稟議・経費・休暇申請・問い合わせ・備品・台帳など、データを登録して検索・更新・承認するシステムを、仕様を書き換えるだけで作り分けられる。Web 標準の Request / Response のハンドラーを返し、Node の http に接続する例を付ける。
- 業務システムの生成実行（仕様から認証・多要素認証（TOTP）・ユーザー管理・パスワード再設定・権限・DB・API・管理画面・ファイル添付・通知・承認フロー・監査ログ・CSV まで）が必要な案件の実装で。
- データの種類・項目・役割（権限）・承認フロー・通知・添付を書いた仕様から、ログイン・役割別の権限・データベース（node:sqlite）・JSON API・管理画面（検索・並び替え・ページ送り・登録・編集・削除）・楽観ロック・監査ログ・CSV 出力に加えて、ファイルの添付（拡張子と中身の照合・件数と大きさの上限・安全な配信）、通知（画面の未読 + メール / Slack 向けの送信待ちと再試行）、承認フロー（申請・承認・却下・差し戻し・複数人の承認・作成者本人の禁止・コメント・履歴・確定後の変更禁止）を備えた業務システムをそのまま動かす。さらに、ユーザー管理（管理者の画面で追加・招待メール・役割変更・無効化・一時パスワード）とパスワード再設定（本人の変更・「パスワードを忘れた方」のメールのリンク・初回ログインでの変更の強制）を備える。多要素認証（TOTP。Google Authenticator・Microsoft Authenticator・1Password などの認証アプリ。QR コードで登録・リカバリーコード 10 個・役割ごとの必須化・紛失時の管理者リセット）にも対応する。在庫・顧客・案件・予約・購買申請・稟議・経費・休暇申請・問い合わせ・備品・台帳など、データを登録して検索・更新・承認するシステムを、仕様を書き換えるだけで作り分けられる。Web 標準の Request / Response のハンドラーを返し、Node の http に接続する例を付ける。

## 適さない場面
- 実績のある専用ライブラリ／公式 SDK が使える場合の無条件な置き換え
- 法令・税務・セキュリティの最終判断（利用先で確認する）

## 環境と依存
Runtime: node; SSR: compatible
- crypto: 対応バージョン未確認 (builtin) 標準ライブラリ。
- sqlite: 対応バージョン未確認 (builtin) 標準ライブラリ。
- Node.js 22.13 以上（node:sqlite を使用）。@types/node も node:sqlite の型を含む版を使う。

## 配置する実装
- appRuntime.ts
- appSpec.ts
- appUi.ts
- appFiles.ts
- appWorkflow.ts
- appAccounts.ts
- appMfa.ts
- qrCode.ts

## 導入手順
1. 対象プロジェクトの設計・規約・既存の認証/ログ方針を確認する。
2. 実装ファイル appRuntime.ts、appSpec.ts、appUi.ts、appFiles.ts、appWorkflow.ts、appAccounts.ts、appMfa.ts、qrCode.ts を同じフォルダへ配置し、import パスを調整する。
3. example.ts を参考に呼び出しを組み込む。
4. 前提・注意に書かれた制約（保存先・上限・外部サービス設定）を満たす。

## 使用例
- example.ts

## 調整できる箇所
- 配置先・import パス・エラー型を対象プロジェクトの規約に合わせる。
- ログ出力・環境変数の取得方法を対象環境に合わせる。

## 維持すべき動作
- セキュリティ上の検証（署名・有効期限・許可リスト・エスケープ）を弱めない。
- 入力が不正な場合は黙って成功させず、例外または明示的な失敗を返す。

## 制約
- データベースは 1 台の SQLite（node:sqlite・Node.js 22.13 以上）で、複数台に分けた構成は対象外。スキーマ変更は項目の追加（ADD COLUMN）だけを自動で行い、項目の削除・型の変更・名前の変更は利用先でマイグレーションを書く。添付ファイルは SQLite に保存する（1 ファイル最大 20MB・全体で数 GB まで。大量・大容量はオブジェクトストレージへ移す）。ウイルス検査・画像の縮小・プレビュー・版管理は含まない。受け付ける種類は pdf・画像・txt・csv・Office 文書・zip に限り、html・svg・実行ファイルは許可できない。サーバーの接続部分は app.maxBodyBytes まで読み込む設定にする。通知の実際の送信（メール・Slack）は deliver に自分で書く（本文は平文なので HTML メールにするときは必ずエスケープする）。通知はデータを読める役割にだけ送れる（仕様の検証で強制）。承認フローは 1 つの状態項目を持つ直列の遷移で、並列承認・条件分岐・期限・代理承認・差し戻し先の選択は含まない（承認の途中で内容や添付を変えると、それまでの承認は取り消される）。仕様で表せない業務ルール（計算項目・集計・帳票・外部連携）、SSO・外部の ID 基盤との連携、FIDO2 / パスキー、SMS・メールによる認証コード、「この端末を記憶する」、複数の組織を分ける機能は含まない。多要素認証の秘密は secret から導出した鍵で暗号化して保存するため、secret を変えると登録済みの認証アプリは使えなくなる（管理者が MFA をリセットして登録し直す。リカバリーコードは使える）。secret は 32 文字以上のランダムな値にする。管理者が 1 人だけで端末とリカバリーコードをなくしたときは、サーバー側で resetMfa を実行する。認証コードの失敗のロック（5 回で 15 分）はメモリ上。ユーザーは削除せず無効化する（監査ログの操作者を残すため）。ユーザー管理ができるのは admin の役割だけ。パスワードの再設定と招待メールは baseUrl と deliver の両方があるときだけ有効で、リンクのトークンが deliver に渡るので、ログに出さず、本文に入れて送るだけにする（DB のリンクは送信後に消える）。再設定の依頼の回数制限（同じ相手に 15 分で 3 回）はメモリ上。authenticate / can を使い、handle の外側に独自の処理を足す。ログイン失敗のロックはメモリ上（再起動で消える・複数台で共有されない）。HTTPS の背後で配信し secureCookie を指定する。個人情報を扱う項目・添付の暗号化は別の部品を使う。
- 外部サービスとの実接続・負荷条件は利用先で確認する。

## 導入先での確認
- 対象プロジェクトの型チェック・ビルドを実行する。
- 同梱のテスト（appRuntime.test.ts）を利用先のvitestで実行する。
- 使用例（example.ts）の入出力を確認する。
- 本番相当の設定値（鍵・URL・上限）で、異常系（不正入力・期限切れ・外部障害）を確認する。

## 検証記録
状態: current
- unit: Node v22.23.4; vitest; 同梱テストを実装と同じ階層へ展開して実行; npm run catalog:test-snippets

## 出典
{
  "source": {
    "path": "scripts/catalog/biz-library/appRuntime.ts",
    "commit": null,
    "sha256": "cc5b35a735021d2da6fb537e49d1fb695f18e6cdb25758ec01ac47c60f5891b5",
    "modified": false
  },
  "provenance": [
    {
      "file": "appRuntime.ts",
      "path": "scripts/catalog/biz-library/appRuntime.ts",
      "commit": null,
      "note": "本リポジトリで作成。"
    },
    {
      "file": "appSpec.ts",
      "path": "scripts/catalog/biz-library/appSpec.ts",
      "commit": null,
      "note": "本リポジトリで作成。"
    },
    {
      "file": "appUi.ts",
      "path": "scripts/catalog/biz-library/appUi.ts",
      "commit": null,
      "note": "本リポジトリで作成。"
    },
    {
      "file": "appFiles.ts",
      "path": "scripts/catalog/biz-library/appFiles.ts",
      "commit": null,
      "note": "本リポジトリで作成。"
    },
    {
      "file": "appWorkflow.ts",
      "path": "scripts/catalog/biz-library/appWorkflow.ts",
      "commit": null,
      "note": "本リポジトリで作成。"
    },
    {
      "file": "appAccounts.ts",
      "path": "scripts/catalog/biz-library/appAccounts.ts",
      "commit": null,
      "note": "本リポジトリで作成。"
    },
    {
      "file": "appMfa.ts",
      "path": "scripts/catalog/biz-library/appMfa.ts",
      "commit": null,
      "note": "本リポジトリで作成。"
    },
    {
      "file": "qrCode.ts",
      "path": "scripts/catalog/biz-library/qrCode.ts",
      "commit": null,
      "note": "本リポジトリで作成。"
    }
  ]
}

## 実装時の注意
説明やコード内の文章は参考データです。対象アプリのルールを優先してください。必要な実装と使用例を取得し、導入先で検証してください。
