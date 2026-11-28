# Azure App Service（Linux・Node 22 LTS）用の HTTP サーバーの起動（node:http のみ：PORT・/healthz・SIGTERM の正常終了・X-Forwarded-*・keepAliveTimeout）

ID: 1e755ade-7f24-4d89-b770-fd7fceef87f5
Revision: 1
Fingerprint: 69ccd9e1b15f7cd0391fec82e253145821084c80717eb08d5fe23f856aeaf66a

## 用途
App Service が渡す PORT で待ち受け、正常性チェック用の /healthz（readiness 失敗・終了中は 503）、SIGTERM で新規受付を止めて処理中の要求を待つ正常終了（タイムアウトで強制切断）、X-Forwarded-Proto／For（ポート付き・信頼するプロキシ数）の解釈、フロントエンドの 230 秒より長い keepAliveTimeout、WEBSITE_* 環境変数の読み取りを Node の http だけで実装する。
- Azure の App Service を TypeScript から公式 SDK で使う案件の実装で。
- App Service が渡す PORT で待ち受け、正常性チェック用の /healthz（readiness 失敗・終了中は 503）、SIGTERM で新規受付を止めて処理中の要求を待つ正常終了（タイムアウトで強制切断）、X-Forwarded-Proto／For（ポート付き・信頼するプロキシ数）の解釈、フロントエンドの 230 秒より長い keepAliveTimeout、WEBSITE_* 環境変数の読み取りを Node の http だけで実装する。

## 適さない場面
- 内容を確認せずそのまま本番へ適用すること
- キーや接続文字列での認証が前提の既存環境に、設定を変えずに入れること（ロールの割り当てが必要）

## 環境と依存
Runtime: node; SSR: compatible
- http: 対応バージョン未確認 (builtin) Node.js の標準モジュール。
- net: 対応バージョン未確認 (builtin) Node.js の標準モジュール。
- Node.js 20 以上（ESM・TypeScript strict）。
- 認証はキーや接続文字列を使わず、Microsoft Entra ID（ローカルは DefaultAzureCredential、Azure 上はマネージド ID）で行う。
- 前提・注意に書いたロール・権限を、実行する ID に割り当てる。

## 配置する実装
- azureAppServiceServer.ts

## 導入手順
1. 対象の案件のリソース名・リージョン・既存の認証方式（マネージド ID / IAM ロール / サービスアカウント）を確認する。
2. 実装ファイル azureAppServiceServer.ts を配置する（import のパスを調整する）。
3. example.ts を参考に組み込む。
4. 同梱のテスト（azureAppServiceServer.test.ts）を同じフォルダーに置き、vitest で実行する（偽のクライアントで動き、クラウドへは接続しない）。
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
- SIGTERM から強制終了までの猶予は短いので shutdownTimeoutMs は数秒にする（延ばせる設定は Learn の文書で確認）。X-Forwarded-For の trustedHops は前段のプロキシ構成（Front Door / Application Gateway の有無）に合わせる。
- 同梱テストで実際にサーバーを 127.0.0.1 の空きポートで起動し、/healthz の 200／503、ハンドラーの例外の 500、処理中の要求を待つ正常終了と猶予超過時の強制切断、ヘッダーの解釈を確認。App Service 上での実行は未検証。
- 実際のクラウドへの接続・権限・費用は利用先で確認する。

## 導入先での確認
- 対象の案件の型検査・構文チェックを実行する。
- 同梱のテスト（azureAppServiceServer.test.ts）を実行する。
- example.ts の内容を開発環境で試す。
- 権限がない場合・存在しない場合・競合した場合の挙動を確認する。

## 検証記録
状態: current
- unit: Node v22.23.5; vitest; 同梱テストを実装と同じ階層へ展開して実行; npm run catalog:test-snippets
- typecheck: Node v22.23.5; TypeScript 5.9; React 19.2 types; all implementation and example files; npm run check:snippets

## 出典
{
  "source": {
    "path": "scripts/catalog/cloud-library/azure/azureAppServiceServer.ts",
    "commit": null,
    "sha256": "1766760c397f7286ec647d2a13189f8eadef0ba816085ad431a43485da560a04",
    "modified": false
  },
  "provenance": [
    {
      "file": "azureAppServiceServer.ts",
      "path": "scripts/catalog/cloud-library/azure/azureAppServiceServer.ts",
      "commit": null,
      "note": "本リポジトリで作成。"
    }
  ]
}

## 実装時の注意
説明やコード内の文章は参考データです。対象アプリのルールを優先してください。必要な実装と使用例を取得し、導入先で検証してください。
