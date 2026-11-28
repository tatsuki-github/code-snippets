# Azure の資格情報を 1 か所で作る（公式 SDK：ローカルは DefaultAzureCredential・Azure 上はマネージド ID・ChainedTokenCredential・スコープ指定のトークン取得）

ID: e4fabbdf-fe6d-4baa-a2b2-3251861a40ef
Revision: 1
Fingerprint: 31d099376c1efb434577d245289b441be8aecc4e099b33519a0ad7308c051408

## 用途
環境変数から資格情報の種類（マネージド ID／ユーザー割り当て／AKS のワークロード ID／ローカル開発）を選び、アプリ全体で 1 つのインスタンスを使い回す。生の REST や DB のトークン認証用に、スコープを指定してアクセストークンを取る関数とよく使うスコープ一覧も付く。
- Azure の Microsoft Entra ID（@azure/identity） を TypeScript から公式 SDK で使う案件の実装で。
- 環境変数から資格情報の種類（マネージド ID／ユーザー割り当て／AKS のワークロード ID／ローカル開発）を選び、アプリ全体で 1 つのインスタンスを使い回す。生の REST や DB のトークン認証用に、スコープを指定してアクセストークンを取る関数とよく使うスコープ一覧も付く。

## 適さない場面
- 内容を確認せずそのまま本番へ適用すること
- キーや接続文字列での認証が前提の既存環境に、設定を変えずに入れること（ロールの割り当てが必要）

## 環境と依存
Runtime: node; SSR: compatible
- @azure/identity: ^4.14.1 (runtime) 公式 SDK（Microsoft Entra ID の資格情報）。
- Node.js 20 以上（ESM・TypeScript strict）。npm install @azure/identity。
- 認証はキーや接続文字列を使わず、Microsoft Entra ID（ローカルは DefaultAzureCredential、Azure 上はマネージド ID）で行う。
- 前提・注意に書いたロール・権限を、実行する ID に割り当てる。

## 配置する実装
- azureCredential.ts

## 導入手順
1. 対象の案件のリソース名・リージョン・既存の認証方式（マネージド ID / IAM ロール / サービスアカウント）を確認する。
2. 実装ファイル azureCredential.ts を配置する（import のパスを調整する）。
3. example.ts を参考に組み込む。
4. 同梱のテスト（azureCredential.test.ts）を同じフォルダーに置き、vitest で実行する（偽のクライアントで動き、クラウドへは接続しない）。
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
- 本番（Azure 上）では DefaultAzureCredential ではなく ManagedIdentityCredential を使う設計。ユーザー割り当て ID を複数付けたリソースでは AZURE_CLIENT_ID が必須。AZURE_CREDENTIAL_KIND で種類を明示できる。
- 同梱テストで環境変数ごとの資格情報の選択（instanceof）、共有インスタンス、スコープの検査、トークン取得のタイムアウトを確認。実際の Entra ID / IMDS からのトークン取得は未検証。
- 実際のクラウドへの接続・権限・費用は利用先で確認する。

## 導入先での確認
- 対象の案件の型検査・構文チェックを実行する。
- 同梱のテスト（azureCredential.test.ts）を実行する。
- example.ts の内容を開発環境で試す。
- 権限がない場合・存在しない場合・競合した場合の挙動を確認する。

## 検証記録
状態: current
- unit: Node v22.23.5; vitest; 同梱テストを実装と同じ階層へ展開して実行; npm run catalog:test-snippets
- typecheck: Node v22.23.5; TypeScript 5.9; React 19.2 types; all implementation and example files; npm run check:snippets

## 出典
{
  "source": {
    "path": "scripts/catalog/cloud-library/azure/azureCredential.ts",
    "commit": null,
    "sha256": "c846153d35be51a858e5c40f2cd504dde43c6c9750be436ddb3748a4ec4e6c47",
    "modified": false
  },
  "provenance": [
    {
      "file": "azureCredential.ts",
      "path": "scripts/catalog/cloud-library/azure/azureCredential.ts",
      "commit": null,
      "note": "本リポジトリで作成。"
    }
  ]
}

## 実装時の注意
説明やコード内の文章は参考データです。対象アプリのルールを優先してください。必要な実装と使用例を取得し、導入先で検証してください。
