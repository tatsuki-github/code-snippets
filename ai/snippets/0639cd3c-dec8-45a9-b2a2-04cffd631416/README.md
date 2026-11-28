# Azure Cosmos DB の型付きリポジトリ（公式 SDK・マネージド ID：取得・作成・ETag 楽観ロック・読み直して再実行・パッチ・継続トークンのページング）

ID: 0639cd3c-dec8-45a9-b2a2-04cffd631416
Revision: 1
Fingerprint: 6ca674e1645bbf8b5a24902121d9bb5d9b15284f9cabbe8917577f51dab63054

## 用途
@azure/cosmos を aadCredentials（キーなし）で使う型付きリポジトリ。404 → undefined、409／412／404 を独自エラーに変換し、ETag の If-Match による置き換え、412 で読み直して再実行する update、条件付き patch、冪等な delete、パラメーター付きクエリの継続トークンでのページングを提供する（接続文字列だけで動く pc-library の azureCosmosClient.ts とは別の、公式 SDK 版）。
- Azure の Cosmos DB を TypeScript から公式 SDK で使う案件の実装で。
- @azure/cosmos を aadCredentials（キーなし）で使う型付きリポジトリ。404 → undefined、409／412／404 を独自エラーに変換し、ETag の If-Match による置き換え、412 で読み直して再実行する update、条件付き patch、冪等な delete、パラメーター付きクエリの継続トークンでのページングを提供する（接続文字列だけで動く pc-library の azureCosmosClient.ts とは別の、公式 SDK 版）。

## 適さない場面
- 内容を確認せずそのまま本番へ適用すること
- キーや接続文字列での認証が前提の既存環境に、設定を変えずに入れること（ロールの割り当てが必要）

## 環境と依存
Runtime: node; SSR: compatible
- @azure/cosmos: ^4.10.2 (runtime) 公式 SDK（Cosmos DB NoSQL API）。
- @azure/identity: ^4.14.1 (runtime) TokenCredential の型（資格情報は呼び出し側で作る）。
- Node.js 20 以上（ESM・TypeScript strict）。npm install @azure/cosmos @azure/identity。
- 認証はキーや接続文字列を使わず、Microsoft Entra ID（ローカルは DefaultAzureCredential、Azure 上はマネージド ID）で行う。
- 前提・注意に書いたロール・権限を、実行する ID に割り当てる。

## 配置する実装
- azureCosmosRepository.ts

## 導入手順
1. 対象の案件のリソース名・リージョン・既存の認証方式（マネージド ID / IAM ロール / サービスアカウント）を確認する。
2. 実装ファイル azureCosmosRepository.ts を配置する（import のパスを調整する）。
3. example.ts を参考に組み込む。
4. 同梱のテスト（azureCosmosRepository.test.ts）を同じフォルダーに置き、vitest で実行する（偽のクライアントで動き、クラウドへは接続しない）。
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
- Cosmos DB のデータプレーン RBAC（Cosmos DB Built-in Data Contributor）を MI に付与する必要があり、Azure の IAM ロールでは読み書きできない。データプレーン RBAC ではデータベース・コンテナーを作れないので IaC で作る。429 の再試行は SDK の既定に任せている。
- 同梱テスト（SDK の Container と同じ形の偽物）で 404・409・412・再実行・patch の条件・冪等な delete・空ページを含むページングを確認。実際の Azure への接続は未検証。
- 実際のクラウドへの接続・権限・費用は利用先で確認する。

## 導入先での確認
- 対象の案件の型検査・構文チェックを実行する。
- 同梱のテスト（azureCosmosRepository.test.ts）を実行する。
- example.ts の内容を開発環境で試す。
- 権限がない場合・存在しない場合・競合した場合の挙動を確認する。

## 検証記録
状態: current
- unit: Node v22.23.5; vitest; 同梱テストを実装と同じ階層へ展開して実行; npm run catalog:test-snippets
- typecheck: Node v22.23.5; TypeScript 5.9; React 19.2 types; all implementation and example files; npm run check:snippets

## 出典
{
  "source": {
    "path": "scripts/catalog/cloud-library/azure/azureCosmosRepository.ts",
    "commit": null,
    "sha256": "926042855e5b7d59d3b95634874313eedef629353ff39d43c526746d919b2ddd",
    "modified": false
  },
  "provenance": [
    {
      "file": "azureCosmosRepository.ts",
      "path": "scripts/catalog/cloud-library/azure/azureCosmosRepository.ts",
      "commit": null,
      "note": "本リポジトリで作成。"
    }
  ]
}

## 実装時の注意
説明やコード内の文章は参考データです。対象アプリのルールを優先してください。必要な実装と使用例を取得し、導入先で検証してください。
