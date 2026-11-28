# Amazon S3 のオブジェクト操作（AWS SDK v3 公式 SDK 版・IAM ロール：上書き禁止の put・Buffer で get・head の 404・一覧のページング・署名付き GET / PUT）

ID: 4c2614bb-fd48-454c-ab9b-6a6e9374ae8b
Revision: 1
Fingerprint: 7eaa7d125ff1ab8f2318e4c130f66da2fff3f6fb570b1d64ae020a0e19f65bec

## 用途
S3Client を受け取り、Content-Type 付きのアップロード（IfNoneMatch '*' で作成のみ）、Buffer での取得、存在確認、paginateListObjectsV2 による一覧、削除、getSignedUrl による署名付き GET / PUT URL の発行を行う。
- AWS の S3 を TypeScript から公式 SDK で使う案件の実装で。
- S3Client を受け取り、Content-Type 付きのアップロード（IfNoneMatch '*' で作成のみ）、Buffer での取得、存在確認、paginateListObjectsV2 による一覧、削除、getSignedUrl による署名付き GET / PUT URL の発行を行う。

## 適さない場面
- 内容を確認せずそのまま本番へ適用すること
- キーや接続文字列での認証が前提の既存環境に、設定を変えずに入れること（ロールの割り当てが必要）

## 環境と依存
Runtime: node; SSR: compatible
- @aws-sdk/client-s3: ^3.1179.0 (runtime) 公式 SDK（AWS SDK for JavaScript v3）。
- @aws-sdk/s3-request-presigner: ^3.1179.0 (runtime) 署名付き URL（getSignedUrl）。
- Node.js 20 以上（ESM・TypeScript strict）。npm install @aws-sdk/client-s3 @aws-sdk/s3-request-presigner。
- 認証はアクセスキーを書かず、既定の資格情報チェーン（Lambda / ECS の IAM ロール、ローカルは AWS SSO などのプロファイル）に任せる。
- 前提・注意に書いたロール・権限を、実行する ID に割り当てる。

## 配置する実装
- awsS3Storage.ts

## 導入手順
1. 対象の案件のリソース名・リージョン・既存の認証方式（マネージド ID / IAM ロール / サービスアカウント）を確認する。
2. 実装ファイル awsS3Storage.ts を配置する（import のパスを調整する）。
3. example.ts を参考に組み込む。
4. 同梱のテスト（awsS3Storage.test.ts）を同じフォルダーに置き、vitest で実行する（偽のクライアントで動き、クラウドへは接続しない）。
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
- 必要な権限は s3:PutObject / GetObject / ListBucket / DeleteObject。署名付き URL の有効期限は最大 7 日だが、IAM ロールの一時資格情報で署名するとセッションの失効時刻で先に切れる。get は全体をメモリに読むので大きいファイルはストリームで扱う。SDK を使わない SigV4 版は biz-library の s3Presign.ts。
- 同梱テスト（send を差し替えた S3Client）で IfNoneMatch の 412・NoSuchKey / NotFound の 404・ContinuationToken のページングを確認し、署名付き URL は本物の getSignedUrl でオフライン生成して有効期限・SignedHeaders を確認。実際の AWS への接続は未検証。
- 実際のクラウドへの接続・権限・費用は利用先で確認する。

## 導入先での確認
- 対象の案件の型検査・構文チェックを実行する。
- 同梱のテスト（awsS3Storage.test.ts）を実行する。
- example.ts の内容を開発環境で試す。
- 権限がない場合・存在しない場合・競合した場合の挙動を確認する。

## 検証記録
状態: current
- unit: Node v22.23.5; vitest; 同梱テストを実装と同じ階層へ展開して実行; npm run catalog:test-snippets
- typecheck: Node v22.23.5; TypeScript 5.9; React 19.2 types; all implementation and example files; npm run check:snippets

## 出典
{
  "source": {
    "path": "scripts/catalog/cloud-library/aws/awsS3Storage.ts",
    "commit": null,
    "sha256": "16db27b727590721c358ec3ecca39005a9950e4010470f4e910e48fec830a00c",
    "modified": false
  },
  "provenance": [
    {
      "file": "awsS3Storage.ts",
      "path": "scripts/catalog/cloud-library/aws/awsS3Storage.ts",
      "commit": null,
      "note": "本リポジトリで作成。"
    }
  ]
}

## 実装時の注意
説明やコード内の文章は参考データです。対象アプリのルールを優先してください。必要な実装と使用例を取得し、導入先で検証してください。
