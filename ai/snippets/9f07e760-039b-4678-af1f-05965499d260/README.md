# Azure Blob Storage（公式 SDK・マネージド ID：上書き禁止のアップロード・Buffer へのダウンロード・接頭辞の一覧・ユーザー委任 SAS）

ID: 9f07e760-039b-4678-af1f-05965499d260
Revision: 2
Fingerprint: b2193535905979bcfcdca636edfaae388fb6a1354e5ce74e106b74a2164566fb

## 用途
@azure/storage-blob を資格情報（アカウントキーなし）で使う。Buffer／stream のアップロード（Content-Type・If-None-Match: * で上書き禁止）、ETag を固定した Buffer へのダウンロード（404 → undefined・サイズ上限）、exists、接頭辞と継続トークンでの一覧、冪等な削除、getUserDelegationKey + generateBlobSASQueryParameters による読み取り／書き込みのユーザー委任 SAS を提供する（共有キーで動く pc-library の azureBlobClient.ts とは別の、公式 SDK 版）。
- Azure の Blob Storage を TypeScript から公式 SDK で使う案件の実装で。
- @azure/storage-blob を資格情報（アカウントキーなし）で使う。Buffer／stream のアップロード（Content-Type・If-None-Match: * で上書き禁止）、ETag を固定した Buffer へのダウンロード（404 → undefined・サイズ上限）、exists、接頭辞と継続トークンでの一覧、冪等な削除、getUserDelegationKey + generateBlobSASQueryParameters による読み取り／書き込みのユーザー委任 SAS を提供する（共有キーで動く pc-library の azureBlobClient.ts とは別の、公式 SDK 版）。

## 適さない場面
- 内容を確認せずそのまま本番へ適用すること
- キーや接続文字列での認証が前提の既存環境に、設定を変えずに入れること（ロールの割り当てが必要）

## 環境と依存
Runtime: node; SSR: compatible
- stream: 対応バージョン未確認 (builtin) Node.js の標準モジュール。
- @azure/storage-blob: ^12.34.0 (runtime) 公式 SDK（Blob Storage）。SAS の生成も含む。
- @azure/identity: ^4.14.1 (runtime) TokenCredential の型（資格情報は呼び出し側で作る）。
- Node.js 20 以上（ESM・TypeScript strict）。npm install @azure/storage-blob @azure/identity。
- 認証はキーや接続文字列を使わず、Microsoft Entra ID（ローカルは DefaultAzureCredential、Azure 上はマネージド ID）で行う。
- 前提・注意に書いたロール・権限を、実行する ID に割り当てる。

## 配置する実装
- azureBlobStorage.ts

## 導入手順
1. 対象の案件のリソース名・リージョン・既存の認証方式（マネージド ID / IAM ロール / サービスアカウント）を確認する。
2. 実装ファイル azureBlobStorage.ts を配置する（import のパスを調整する）。
3. example.ts を参考に組み込む。
4. 同梱のテスト（azureBlobStorage.test.ts）を同じフォルダーに置き、vitest で実行する（偽のクライアントで動き、クラウドへは接続しない）。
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
- MI に Storage Blob Data Contributor が必要（ユーザー委任キーの取得もこのロールに含まれる）。ユーザー委任キー・SAS の有効期間は最長 7 日で、ここでは maxSasMinutes（既定 1 日）で上限を設ける。SAS の URL は持っている人なら誰でも使えるのでログに出さない。
- 同梱テスト（偽の BlobServiceClient）で上書き禁止（409・412）、404、ダウンロード中の更新（412）の読み直し、サイズ上限、ページング、名前の検査を確認。SAS は SDK の本物の generateBlobSASQueryParameters で sp・sr・spr・st（5 分前）・se・skoid を確認。実際の Azure への接続は未検証。
- 実際のクラウドへの接続・権限・費用は利用先で確認する。

## 導入先での確認
- 対象の案件の型検査・構文チェックを実行する。
- 同梱のテスト（azureBlobStorage.test.ts）を実行する。
- example.ts の内容を開発環境で試す。
- 権限がない場合・存在しない場合・競合した場合の挙動を確認する。

## 検証記録
状態: current
- unit: Node v22.23.5; vitest; 同梱テストを実装と同じ階層へ展開して実行; npm run catalog:test-snippets
- typecheck: Node v22.23.5; TypeScript 5.9; React 19.2 types; all implementation and example files; npm run check:snippets

## 出典
{
  "source": {
    "path": "scripts/catalog/cloud-library/azure/azureBlobStorage.ts",
    "commit": null,
    "sha256": "b764e2c3b4d3b4ccbbeb4f6fe3122c2534e5a89df853ddf366cb5ab351ca6e44",
    "modified": false
  },
  "provenance": [
    {
      "file": "azureBlobStorage.ts",
      "path": "scripts/catalog/cloud-library/azure/azureBlobStorage.ts",
      "commit": null,
      "note": "本リポジトリで作成。"
    }
  ]
}

## 実装時の注意
説明やコード内の文章は参考データです。対象アプリのルールを優先してください。必要な実装と使用例を取得し、導入先で検証してください。
