# Azure App Service（Linux・Node 22 LTS）の Bicep（マネージド ID・HTTPS のみ・TLS 1.2・FTP 無効・正常性チェック・Key Vault 参照・staging スロット）

ID: b550ae49-738f-434c-aa78-f13d38678885
Revision: 1
Fingerprint: 30e8dc5bf58e4e89ced4b90c6a4213df37f08fb81f144ea86e02e4d5675a0bdd

## 用途
App Service プラン（Linux）と Web アプリ（linuxFxVersion 'NODE|22-lts'）を作る Bicep。システム割り当てマネージド ID、httpsOnly、minTlsVersion 1.2、ftpsState Disabled と基本認証の無効化、alwaysOn、healthCheckPath、appCommandLine、WEBSITE_RUN_FROM_PACKAGE などのアプリ設定、Key Vault 参照の秘密と Key Vault Secrets User のロール割り当て、staging スロットとスロット固定の設定を含む。
- Azure の App Service を使う案件の実装で。
- App Service プラン（Linux）と Web アプリ（linuxFxVersion 'NODE|22-lts'）を作る Bicep。システム割り当てマネージド ID、httpsOnly、minTlsVersion 1.2、ftpsState Disabled と基本認証の無効化、alwaysOn、healthCheckPath、appCommandLine、WEBSITE_RUN_FROM_PACKAGE などのアプリ設定、Key Vault 参照の秘密と Key Vault Secrets User のロール割り当て、staging スロットとスロット固定の設定を含む。

## 適さない場面
- 内容を確認せずそのまま本番へ適用すること
- キーや接続文字列での認証が前提の既存環境に、設定を変えずに入れること（ロールの割り当てが必要）

## 環境と依存
Runtime: universal; SSR: compatible

- Azure CLI 2.60 以上（az bicep / az deployment group create）。
- 認証はキーや接続文字列を使わず、Microsoft Entra ID（ローカルは DefaultAzureCredential、Azure 上はマネージド ID）で行う。
- 前提・注意に書いたロール・権限を、実行する ID に割り当てる。

## 配置する実装
- azureAppServiceNode22.bicep

## 導入手順
1. 対象の案件のリソース名・リージョン・既存の認証方式（マネージド ID / IAM ロール / サービスアカウント）を確認する。
2. 実装ファイル azureAppServiceNode22.bicep を配置する。
3. example.md を参考に組み込む。
4. 開発環境のクラウドで、ロールの割り当てと実際の読み書きを確認する。

## 使用例
- example.md

## 調整できる箇所
- リソース名・エンドポイント・リージョンを環境変数や設定から渡す。
- ログ出力・エラーの型を既存の設計に合わせる。

## 維持すべき動作
- 秘密情報（キー・接続文字列・パスワード）をコードに書かず、キーなしの認証を使う。
- 条件付き書き込み（ETag・バージョン・上書き禁止）や、存在しないときの扱い（404 を値なしにする）を弱めない。
- SDK の既定の再試行と、ここで足した再試行を二重にしない。

## 制約
- スロットと Always On には S1 以上のプランが必要。テンプレートを適用する ID には Key Vault にロールを付ける権限が要る。ロールの反映前は Key Vault 参照が解決されないことがある。
- リソース種別・API バージョン（Microsoft.Web 2024-04-01）・プロパティ名を Azure の ARM スキーマ（azure-resource-manager-schemas の Microsoft.Web.json）と照合した。az bicep build・実際のデプロイは未検証（環境に Bicep CLI がないため。example.md に az bicep build と what-if の手順を記載）。
- 実際のクラウドへの接続・権限・費用は利用先で確認する。

## 導入先での確認
- az bicep build でエラーと警告がないことを確認する。
- example.md の内容を開発環境で試す。
- 権限がない場合・存在しない場合・競合した場合の挙動を確認する。

## 検証記録
状態: current
- typecheck: Node v22.23.5; TypeScript 5.9; React 19.2 types; all implementation and example files; npm run check:snippets

## 出典
{
  "source": {
    "path": "scripts/catalog/cloud-library/azure/azureAppServiceNode22.bicep",
    "commit": null,
    "sha256": "40d28ab819c4e2c704f64fbd00d0c9aac92d549ff8948e7c62c5516aa9adfc7a",
    "modified": false
  },
  "provenance": [
    {
      "file": "azureAppServiceNode22.bicep",
      "path": "scripts/catalog/cloud-library/azure/azureAppServiceNode22.bicep",
      "commit": null,
      "note": "本リポジトリで作成。"
    }
  ]
}

## 実装時の注意
説明やコード内の文章は参考データです。対象アプリのルールを優先してください。必要な実装と使用例を取得し、導入先で検証してください。
