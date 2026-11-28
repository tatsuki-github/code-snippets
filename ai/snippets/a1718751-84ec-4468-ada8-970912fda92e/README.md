# Azure Functions の HTTP 関数（Node.js v4 モデル：JSON の検証・problem+json のエラー・ルートパラメーター・authLevel・ヘルスチェック）

ID: a1718751-84ec-4468-ada8-970912fda92e
Revision: 1
Fingerprint: 06fe4c96a206fe41eb8cc10b521e451fc70b1dd05e7c595bf84ac3a457f027e0

## 用途
@azure/functions v4 の HTTP 関数の雛形。Content-Type・サイズ上限・構文・項目ごとの JSON 検証、RFC 9457 の application/problem+json でのエラー応答、ルートパラメーター、authLevel、依存先を確認するヘルスチェックを持ち、ハンドラーを export して登録（registerHttpFunctions）と分けているので HttpRequest と InvocationContext を作って直接テストできる。
- Azure の Azure Functions を TypeScript から公式 SDK で使う案件の実装で。
- @azure/functions v4 の HTTP 関数の雛形。Content-Type・サイズ上限・構文・項目ごとの JSON 検証、RFC 9457 の application/problem+json でのエラー応答、ルートパラメーター、authLevel、依存先を確認するヘルスチェックを持ち、ハンドラーを export して登録（registerHttpFunctions）と分けているので HttpRequest と InvocationContext を作って直接テストできる。

## 適さない場面
- 内容を確認せずそのまま本番へ適用すること
- キーや接続文字列での認証が前提の既存環境に、設定を変えずに入れること（ロールの割り当てが必要）

## 環境と依存
Runtime: node; SSR: compatible
- @azure/functions: ^4.17.1 (runtime) Azure Functions の Node.js v4 プログラミングモデル。
- Node.js 20 以上（ESM・TypeScript strict）。npm install @azure/functions。
- 認証はキーや接続文字列を使わず、Microsoft Entra ID（ローカルは DefaultAzureCredential、Azure 上はマネージド ID）で行う。
- 前提・注意に書いたロール・権限を、実行する ID に割り当てる。

## 配置する実装
- azureFunctionsHttp.ts

## 導入手順
1. 対象の案件のリソース名・リージョン・既存の認証方式（マネージド ID / IAM ロール / サービスアカウント）を確認する。
2. 実装ファイル azureFunctionsHttp.ts を配置する（import のパスを調整する）。
3. example.ts を参考に組み込む。
4. 同梱のテスト（azureFunctionsHttp.test.ts）を同じフォルダーに置き、vitest で実行する（偽のクライアントで動き、クラウドへは接続しない）。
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
- ルートの前に host.json の routePrefix（既定 api）が付く。authLevel 'function' は関数キーが必要。@azure/functions は CommonJS なので、ESM のまま Node で直接 import すると一部の名前付き import が解決できない（TypeScript を CommonJS に出力するか、バンドルする）。
- 同梱テストで HttpRequest と InvocationContext を作ってハンドラーを直接呼び、201・Location・422（項目ごと）・415・400・413・500（内部メッセージを返さない）・404・ヘルスチェックの 503 を確認。Functions ホスト上での実行は未検証。
- 実際のクラウドへの接続・権限・費用は利用先で確認する。

## 導入先での確認
- 対象の案件の型検査・構文チェックを実行する。
- 同梱のテスト（azureFunctionsHttp.test.ts）を実行する。
- example.ts の内容を開発環境で試す。
- 権限がない場合・存在しない場合・競合した場合の挙動を確認する。

## 検証記録
状態: current
- unit: Node v22.23.5; vitest; 同梱テストを実装と同じ階層へ展開して実行; npm run catalog:test-snippets
- typecheck: Node v22.23.5; TypeScript 5.9; React 19.2 types; all implementation and example files; npm run check:snippets

## 出典
{
  "source": {
    "path": "scripts/catalog/cloud-library/azure/azureFunctionsHttp.ts",
    "commit": null,
    "sha256": "c0497cbeaa7e2ef22d7decda8010bb64a0b4533428acf2a122c4335a63f3e02f",
    "modified": false
  },
  "provenance": [
    {
      "file": "azureFunctionsHttp.ts",
      "path": "scripts/catalog/cloud-library/azure/azureFunctionsHttp.ts",
      "commit": null,
      "note": "本リポジトリで作成。"
    }
  ]
}

## 実装時の注意
説明やコード内の文章は参考データです。対象アプリのルールを優先してください。必要な実装と使用例を取得し、導入先で検証してください。
