# Azure App Service（Linux・Node 22 LTS）の Terraform（azurerm 4：azurerm_linux_web_app・マネージド ID・TLS 1.2・FTP 無効・正常性チェック・Key Vault 参照・スロット）

ID: f111b564-76b3-4012-8b99-ee98789be3d1
Revision: 1
Fingerprint: c427cfa64718783a3a300c492551c0d7b079e172eb1059cb77498b75c1b1e734

## 用途
Bicep 版と同じ構成を azurerm 4 系で作るモジュール。azurerm_service_plan（Linux）、azurerm_linux_web_app（application_stack の node_version "22-lts"・SystemAssigned の identity・https_only・site_config の minimum_tls_version／ftps_state／health_check_path／app_command_line）、azurerm_linux_web_app_slot、Key Vault 参照と Key Vault Secrets User のロール割り当てを含む。
- Azure の App Service を使う案件の実装で。
- Bicep 版と同じ構成を azurerm 4 系で作るモジュール。azurerm_service_plan（Linux）、azurerm_linux_web_app（application_stack の node_version "22-lts"・SystemAssigned の identity・https_only・site_config の minimum_tls_version／ftps_state／health_check_path／app_command_line）、azurerm_linux_web_app_slot、Key Vault 参照と Key Vault Secrets User のロール割り当てを含む。

## 適さない場面
- 内容を確認せずそのまま本番へ適用すること
- キーや接続文字列での認証が前提の既存環境に、設定を変えずに入れること（ロールの割り当てが必要）

## 環境と依存
Runtime: universal; SSR: compatible

- Terraform 1.5 以上 + azurerm プロバイダー 4 系。
- 認証はキーや接続文字列を使わず、Microsoft Entra ID（ローカルは DefaultAzureCredential、Azure 上はマネージド ID）で行う。
- 前提・注意に書いたロール・権限を、実行する ID に割り当てる。

## 配置する実装
- azureAppServiceNode22.tf

## 導入手順
1. 対象の案件のリソース名・リージョン・既存の認証方式（マネージド ID / IAM ロール / サービスアカウント）を確認する。
2. 実装ファイル azureAppServiceNode22.tf を配置する。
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
- azurerm 4.65 以上（< 5.0）が前提。スロットと Always On には S1 以上のプランが必要。Terraform を実行する ID には Key Vault にロールを付ける権限が要る。
- 引数名を terraform-provider-azurerm の公式文書（linux_web_app・linux_web_app_slot・service_plan・role_assignment、main ブランチ）と照合した。terraform validate／plan・実際のデプロイは未検証（環境に terraform がないため）。
- 実際のクラウドへの接続・権限・費用は利用先で確認する。

## 導入先での確認
- terraform validate と terraform plan を実行する。
- example.md の内容を開発環境で試す。
- 権限がない場合・存在しない場合・競合した場合の挙動を確認する。

## 検証記録
状態: current
- typecheck: Node v22.23.5; TypeScript 5.9; React 19.2 types; all implementation and example files; npm run check:snippets

## 出典
{
  "source": {
    "path": "scripts/catalog/cloud-library/azure/azureAppServiceNode22.tf",
    "commit": null,
    "sha256": "b6082a6291a9b5d9d59a1ee86bcf18dd03bb3b658e2cc112fd81bf6578617ca6",
    "modified": false
  },
  "provenance": [
    {
      "file": "azureAppServiceNode22.tf",
      "path": "scripts/catalog/cloud-library/azure/azureAppServiceNode22.tf",
      "commit": null,
      "note": "本リポジトリで作成。"
    }
  ]
}

## 実装時の注意
説明やコード内の文章は参考データです。対象アプリのルールを優先してください。必要な実装と使用例を取得し、導入先で検証してください。
