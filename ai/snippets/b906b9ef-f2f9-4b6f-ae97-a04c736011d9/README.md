# Secret Manager の値の取得（公式 SDK・ADC：latest / 版指定・CRC32C の検証・TTL キャッシュ・NOT_FOUND の例外）

ID: b906b9ef-f2f9-4b6f-ae97-a04c736011d9
Revision: 1
Fingerprint: 225ccd83245e092f337d8bd1ef8a12ad820c66a6b843947cd4e334b709aa76b0

## 用途
@google-cloud/secret-manager の accessSecretVersion で秘密の値を取り出し、payload.dataCrc32c がある場合は自前の CRC32C で検証する。TTL キャッシュ（同時取得の集約・失敗はキャッシュしない）と、NOT_FOUND・無効化された版・権限不足を分けた例外を提供する。
- Google Cloud の Secret Manager を TypeScript から公式 SDK で使う案件の実装で。
- @google-cloud/secret-manager の accessSecretVersion で秘密の値を取り出し、payload.dataCrc32c がある場合は自前の CRC32C で検証する。TTL キャッシュ（同時取得の集約・失敗はキャッシュしない）と、NOT_FOUND・無効化された版・権限不足を分けた例外を提供する。

## 適さない場面
- 内容を確認せずそのまま本番へ適用すること
- キーや接続文字列での認証が前提の既存環境に、設定を変えずに入れること（ロールの割り当てが必要）

## 環境と依存
Runtime: node; SSR: compatible
- @google-cloud/secret-manager: ^8.0.0 (runtime) 公式 SDK（createSecretCache で SecretManagerServiceClient を作る）。
- Node.js 20 以上（ESM・TypeScript strict）。npm install @google-cloud/secret-manager。
- 認証は鍵ファイルを使わず、ADC（Cloud Run / Functions にアタッチしたサービスアカウント、ローカルは gcloud auth application-default login）に任せる。
- 前提・注意に書いたロール・権限を、実行する ID に割り当てる。

## 配置する実装
- gcpSecretManager.ts

## 導入手順
1. 対象の案件のリソース名・リージョン・既存の認証方式（マネージド ID / IAM ロール / サービスアカウント）を確認する。
2. 実装ファイル gcpSecretManager.ts を配置する（import のパスを調整する）。
3. example.ts を参考に組み込む。
4. 同梱のテスト（gcpSecretManager.test.ts）を同じフォルダーに置き、vitest で実行する（偽のクライアントで動き、クラウドへは接続しない）。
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
- 実行サービスアカウントに roles/secretmanager.secretAccessor を（できればシークレット単位で）付与する。latest はキャッシュの TTL の間は古い版が返るので、ローテーション直後に旧版を無効化しない。値はログやエラーメッセージに出さない。
- 同梱テスト（偽のクライアント）で CRC32C の既知の値、number / string / Long 形式の dataCrc32c の検証と破損の検知、NOT_FOUND・FAILED_PRECONDITION・PERMISSION_DENIED の変換、TTL・同時取得の集約・失敗の非キャッシュを確認し、本物のクライアントが受け口の型に合うことを tsc で確認。実際の GCP への接続は未検証。
- 実際のクラウドへの接続・権限・費用は利用先で確認する。

## 導入先での確認
- 対象の案件の型検査・構文チェックを実行する。
- 同梱のテスト（gcpSecretManager.test.ts）を実行する。
- example.ts の内容を開発環境で試す。
- 権限がない場合・存在しない場合・競合した場合の挙動を確認する。

## 検証記録
状態: current
- unit: Node v22.23.5; vitest; 同梱テストを実装と同じ階層へ展開して実行; npm run catalog:test-snippets
- typecheck: Node v22.23.5; TypeScript 5.9; React 19.2 types; all implementation and example files; npm run check:snippets

## 出典
{
  "source": {
    "path": "scripts/catalog/cloud-library/gcp/gcpSecretManager.ts",
    "commit": null,
    "sha256": "bbccc987af8e8ef20d3d05b255516af9f5590e7f01e9da46e8712a2505b2e41e",
    "modified": false
  },
  "provenance": [
    {
      "file": "gcpSecretManager.ts",
      "path": "scripts/catalog/cloud-library/gcp/gcpSecretManager.ts",
      "commit": null,
      "note": "本リポジトリで作成。"
    }
  ]
}

## 実装時の注意
説明やコード内の文章は参考データです。対象アプリのルールを優先してください。必要な実装と使用例を取得し、導入先で検証してください。
