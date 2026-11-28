# Cloud Run functions のハンドラー（Functions Framework：JSON の HTTP 関数・Pub/Sub の CloudEvent・Cloud Storage の finalized イベント）

ID: 18f51e54-7756-4097-bb44-5e2261e0d396
Revision: 1
Fingerprint: 3e71e6acfce3cc4d261284f52d0a7b4b09304bad0d9894fcdb755e26bc322934

## 用途
@google-cloud/functions-framework で、メソッド・Content-Type・本文を検証して統一したエラー JSON を返す HTTP 関数、messagePublished の CloudEvent の base64 を厳密にデコードする Pub/Sub ハンドラー、接頭辞・サイズで絞る Cloud Storage の finalized ハンドラーを作り、functions.http / functions.cloudEvent に登録する。古いイベントと重複イベントを捨てる仕組み付き。
- Google Cloud の Cloud Functions を TypeScript から公式 SDK で使う案件の実装で。
- @google-cloud/functions-framework で、メソッド・Content-Type・本文を検証して統一したエラー JSON を返す HTTP 関数、messagePublished の CloudEvent の base64 を厳密にデコードする Pub/Sub ハンドラー、接頭辞・サイズで絞る Cloud Storage の finalized ハンドラーを作り、functions.http / functions.cloudEvent に登録する。古いイベントと重複イベントを捨てる仕組み付き。

## 適さない場面
- 内容を確認せずそのまま本番へ適用すること
- キーや接続文字列での認証が前提の既存環境に、設定を変えずに入れること（ロールの割り当てが必要）

## 環境と依存
Runtime: node; SSR: compatible
- @google-cloud/functions-framework: ^5.0.5 (runtime) 公式の Functions Framework。
- Node.js 20 以上（ESM・TypeScript strict）。npm install @google-cloud/functions-framework。
- 認証は鍵ファイルを使わず、ADC（Cloud Run / Functions にアタッチしたサービスアカウント、ローカルは gcloud auth application-default login）に任せる。
- 前提・注意に書いたロール・権限を、実行する ID に割り当てる。

## 配置する実装
- gcpCloudFunctionsHandlers.ts

## 導入手順
1. 対象の案件のリソース名・リージョン・既存の認証方式（マネージド ID / IAM ロール / サービスアカウント）を確認する。
2. 実装ファイル gcpCloudFunctionsHandlers.ts を配置する（import のパスを調整する）。
3. example.ts を参考に組み込む。
4. 同梱のテスト（gcpCloudFunctionsHandlers.test.ts）を同じフォルダーに置き、vitest で実行する（偽のクライアントで動き、クラウドへは接続しない）。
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
- --retry を付けた関数は失敗すると最長 7 日再試行されるため、形が不正なイベントは例外にせず記録して終える（ここでは InvalidEventError）。同じバケットに書き戻すと自分のイベントで無限に起動するので出力先を分ける。Push サブスクリプションを自前の HTTP で受けるなら biz-library の pubsubPush を使う。
- 同梱テスト（偽の Request / Response と CloudEvent）で 405・415・400・HttpError・500 の応答、base64 の厳密なデコード、古い・重複・不正なイベントの除外、接頭辞・フォルダー・サイズの絞り込み、@google-cloud/functions-framework/testing の getFunction での登録を確認。実際のデプロイは未検証。
- 実際のクラウドへの接続・権限・費用は利用先で確認する。

## 導入先での確認
- 対象の案件の型検査・構文チェックを実行する。
- 同梱のテスト（gcpCloudFunctionsHandlers.test.ts）を実行する。
- example.ts の内容を開発環境で試す。
- 権限がない場合・存在しない場合・競合した場合の挙動を確認する。

## 検証記録
状態: current
- unit: Node v22.23.5; vitest; 同梱テストを実装と同じ階層へ展開して実行; npm run catalog:test-snippets
- typecheck: Node v22.23.5; TypeScript 5.9; React 19.2 types; all implementation and example files; npm run check:snippets

## 出典
{
  "source": {
    "path": "scripts/catalog/cloud-library/gcp/gcpCloudFunctionsHandlers.ts",
    "commit": null,
    "sha256": "f61f1ccbf6376350a7743f64c48f3d061b3de150a198f3aa7e8104a593e7a366",
    "modified": false
  },
  "provenance": [
    {
      "file": "gcpCloudFunctionsHandlers.ts",
      "path": "scripts/catalog/cloud-library/gcp/gcpCloudFunctionsHandlers.ts",
      "commit": null,
      "note": "本リポジトリで作成。"
    }
  ]
}

## 実装時の注意
説明やコード内の文章は参考データです。対象アプリのルールを優先してください。必要な実装と使用例を取得し、導入先で検証してください。
