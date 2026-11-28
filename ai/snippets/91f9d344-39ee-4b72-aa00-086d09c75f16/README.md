# Google Cloud Storage の操作（公式 SDK・ADC：上書き禁止のアップロード・404 → undefined・pageToken の一覧・冪等な削除・V4 署名付き URL）

ID: 91f9d344-39ee-4b72-aa00-086d09c75f16
Revision: 1
Fingerprint: 24b0e90011bd569fcb82389bb506739c19510f7c7bc66690457fda1bcae9bca0

## 用途
@google-cloud/storage でオブジェクトのアップロード（ifGenerationMatch: 0 で上書き禁止、世代での楽観ロック）・Buffer へのダウンロード・exists・接頭辞での一覧（autoPaginate: false と pageToken）・ignoreNotFound の削除・V4 署名付き URL の作成をまとめた部品。storage.bucket(name) をそのまま渡して使う。
- Google Cloud の Cloud Storage を TypeScript から公式 SDK で使う案件の実装で。
- @google-cloud/storage でオブジェクトのアップロード（ifGenerationMatch: 0 で上書き禁止、世代での楽観ロック）・Buffer へのダウンロード・exists・接頭辞での一覧（autoPaginate: false と pageToken）・ignoreNotFound の削除・V4 署名付き URL の作成をまとめた部品。storage.bucket(name) をそのまま渡して使う。

## 適さない場面
- 内容を確認せずそのまま本番へ適用すること
- キーや接続文字列での認証が前提の既存環境に、設定を変えずに入れること（ロールの割り当てが必要）

## 環境と依存
Runtime: node; SSR: compatible
- @google-cloud/storage: ^9.0.0 (runtime) 公式 SDK（型のみ import。呼び出し側で new Storage() を作る）。
- Node.js 20 以上（ESM・TypeScript strict）。npm install @google-cloud/storage。
- 認証は鍵ファイルを使わず、ADC（Cloud Run / Functions にアタッチしたサービスアカウント、ローカルは gcloud auth application-default login）に任せる。
- 前提・注意に書いたロール・権限を、実行する ID に割り当てる。

## 配置する実装
- gcpCloudStorage.ts

## 導入手順
1. 対象の案件のリソース名・リージョン・既存の認証方式（マネージド ID / IAM ロール / サービスアカウント）を確認する。
2. 実装ファイル gcpCloudStorage.ts を配置する（import のパスを調整する）。
3. example.ts を参考に組み込む。
4. 同梱のテスト（gcpCloudStorage.test.ts）を同じフォルダーに置き、vitest で実行する（偽のクライアントで動き、クラウドへは接続しない）。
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
- 読み書きには roles/storage.objectUser などのロールが要る。Cloud Run / Functions には秘密鍵がないため、署名付き URL は SDK が IAM の signBlob で署名し、実行サービスアカウントに自分自身への「サービス アカウント トークン作成者」（roles/iam.serviceAccountTokenCreator）が必要。V4 の有効期限は最長 7 日。
- 同梱テスト（偽の Bucket / File）で ifGenerationMatch の 412・404 → undefined・ignoreNotFound・pageToken のページング・署名付き URL の引数と 7 日の上限を確認し、本物の Bucket が受け口の型に合うことを tsc で確認。実際の GCP への接続は未検証。
- 実際のクラウドへの接続・権限・費用は利用先で確認する。

## 導入先での確認
- 対象の案件の型検査・構文チェックを実行する。
- 同梱のテスト（gcpCloudStorage.test.ts）を実行する。
- example.ts の内容を開発環境で試す。
- 権限がない場合・存在しない場合・競合した場合の挙動を確認する。

## 検証記録
状態: current
- unit: Node v22.23.5; vitest; 同梱テストを実装と同じ階層へ展開して実行; npm run catalog:test-snippets
- typecheck: Node v22.23.5; TypeScript 5.9; React 19.2 types; all implementation and example files; npm run check:snippets

## 出典
{
  "source": {
    "path": "scripts/catalog/cloud-library/gcp/gcpCloudStorage.ts",
    "commit": null,
    "sha256": "6eb99deb904aae9a65ea113f9c22f47e0f8e040d2e514c6e39706c55e5909641",
    "modified": false
  },
  "provenance": [
    {
      "file": "gcpCloudStorage.ts",
      "path": "scripts/catalog/cloud-library/gcp/gcpCloudStorage.ts",
      "commit": null,
      "note": "本リポジトリで作成。"
    }
  ]
}

## 実装時の注意
説明やコード内の文章は参考データです。対象アプリのルールを優先してください。必要な実装と使用例を取得し、導入先で検証してください。
