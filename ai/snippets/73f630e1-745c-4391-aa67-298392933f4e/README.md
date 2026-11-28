# AWS Secrets Manager の TTL つきキャッシュ（AWS SDK v3 公式 SDK 版・IAM ロール：同時取得の重複排除・JSON の秘密の取り出し・ResourceNotFound のエラー・期限切れの値での縮退）

ID: 73f630e1-745c-4391-aa67-298392933f4e
Revision: 1
Fingerprint: b8ee0d790c9ce872bf959960f3e155ae219b01ea201ebe4c339466da4fbb4895

## 用途
GetSecretValue の結果を TTL だけ保持し、同じ秘密への同時の呼び出しを 1 回にまとめ、JSON の秘密から項目を取り出す。見つからない秘密は SecretNotFoundError、任意で取得失敗時に期限切れの値を使う。
- AWS の Secrets Manager を TypeScript から公式 SDK で使う案件の実装で。
- GetSecretValue の結果を TTL だけ保持し、同じ秘密への同時の呼び出しを 1 回にまとめ、JSON の秘密から項目を取り出す。見つからない秘密は SecretNotFoundError、任意で取得失敗時に期限切れの値を使う。

## 適さない場面
- 内容を確認せずそのまま本番へ適用すること
- キーや接続文字列での認証が前提の既存環境に、設定を変えずに入れること（ロールの割り当てが必要）

## 環境と依存
Runtime: node; SSR: compatible
- @aws-sdk/client-secrets-manager: ^3.1179.0 (runtime) 公式 SDK（AWS SDK for JavaScript v3）。
- Node.js 20 以上（ESM・TypeScript strict）。npm install @aws-sdk/client-secrets-manager。
- 認証はアクセスキーを書かず、既定の資格情報チェーン（Lambda / ECS の IAM ロール、ローカルは AWS SSO などのプロファイル）に任せる。
- 前提・注意に書いたロール・権限を、実行する ID に割り当てる。

## 配置する実装
- awsSecretsManager.ts

## 導入手順
1. 対象の案件のリソース名・リージョン・既存の認証方式（マネージド ID / IAM ロール / サービスアカウント）を確認する。
2. 実装ファイル awsSecretsManager.ts を配置する（import のパスを調整する）。
3. example.ts を参考に組み込む。
4. 同梱のテスト（awsSecretsManager.test.ts）を同じフォルダーに置き、vitest で実行する（偽のクライアントで動き、クラウドへは接続しない）。
5. 開発環境のクラウドで、ロールの割り当てと実際の読み書きを確認する。

## 使用例
- example.ts

## 調整できる箇所
- リソース名・エンドポイント・リージョンを環境変数や設定から渡す。
- ログ出力・エラーの型を既存の設計に合わせる。

## 維持すべき動作
- 秘密情報（キー・接続文字列・パスワード）をコードに書かず、キーなしの認証を使う。
- 条件付き書き込み（ETag・バージョン・上書き禁止）や、存在しないときの扱い（404 を値なしにする）を弱めない。
- SDK の既定の再試行と、ここで足した再試行を二重にしない。

## 制約
- 必要な権限は secretsmanager:GetSecretValue（カスタマー管理の KMS キーなら kms:Decrypt も）。ローテーション後も TTL の間は古い値が返るので、認証エラー時に invalidate() する。値はログやエラーメッセージに出さない。
- 同梱テスト（send を差し替えた SecretsManagerClient）で TTL・invalidate・versionStage 別の保持・同時取得の重複排除・ResourceNotFoundException の変換・staleIfError を確認。実際の AWS への接続は未検証。
- 実際のクラウドへの接続・権限・費用は利用先で確認する。

## 導入先での確認
- 対象の案件の型検査・構文チェックを実行する。
- 同梱のテスト（awsSecretsManager.test.ts）を実行する。
- example.ts の内容を開発環境で試す。
- 権限がない場合・存在しない場合・競合した場合の挙動を確認する。

## 検証記録
状態: current
- unit: Node v22.23.5; vitest; 同梱テストを実装と同じ階層へ展開して実行; npm run catalog:test-snippets
- typecheck: Node v22.23.5; TypeScript 5.9; React 19.2 types; all implementation and example files; npm run check:snippets

## 出典
{
  "source": {
    "path": "scripts/catalog/cloud-library/aws/awsSecretsManager.ts",
    "commit": null,
    "sha256": "f79b0c13d6d09371b24c0d9928cbdd7d7c5fd0a961e78af7d1e9faa233b7b9b6",
    "modified": false
  },
  "provenance": [
    {
      "file": "awsSecretsManager.ts",
      "path": "scripts/catalog/cloud-library/aws/awsSecretsManager.ts",
      "commit": null,
      "note": "本リポジトリで作成。"
    }
  ]
}

## 実装時の注意
説明やコード内の文章は参考データです。対象アプリのルールを優先してください。必要な実装と使用例を取得し、導入先で検証してください。
