# Azure Key Vault のシークレットを読む（公式 SDK・マネージド ID：TTL キャッシュ・同時取得の重複排除・見つからない／無効／期限切れのエラー）

ID: 0fa6ec6c-7799-4545-b392-59a4ed03d230
Revision: 1
Fingerprint: 9db69148bc8cc09fe9ebf50b62c52f6b42ae7c1582e6b8800ae915059a53d302

## 用途
SecretClient を資格情報で使い、シークレットを TTL つきでメモリにキャッシュし、同じ名前の同時取得を 1 回の要求にまとめる。404・無効化・期限切れ・まだ有効でない・権限なしを区別したエラーを返し、ローテーション時の invalidate も持つ。
- Azure の Key Vault を TypeScript から公式 SDK で使う案件の実装で。
- SecretClient を資格情報で使い、シークレットを TTL つきでメモリにキャッシュし、同じ名前の同時取得を 1 回の要求にまとめる。404・無効化・期限切れ・まだ有効でない・権限なしを区別したエラーを返し、ローテーション時の invalidate も持つ。

## 適さない場面
- 内容を確認せずそのまま本番へ適用すること
- キーや接続文字列での認証が前提の既存環境に、設定を変えずに入れること（ロールの割り当てが必要）

## 環境と依存
Runtime: node; SSR: compatible
- @azure/keyvault-secrets: ^4.12.0 (runtime) 公式 SDK（Key Vault のシークレット）。
- @azure/identity: ^4.14.1 (runtime) TokenCredential の型（資格情報は呼び出し側で作る）。
- Node.js 20 以上（ESM・TypeScript strict）。npm install @azure/keyvault-secrets @azure/identity。
- 認証はキーや接続文字列を使わず、Microsoft Entra ID（ローカルは DefaultAzureCredential、Azure 上はマネージド ID）で行う。
- 前提・注意に書いたロール・権限を、実行する ID に割り当てる。

## 配置する実装
- azureKeyVaultSecrets.ts

## 導入手順
1. 対象の案件のリソース名・リージョン・既存の認証方式（マネージド ID / IAM ロール / サービスアカウント）を確認する。
2. 実装ファイル azureKeyVaultSecrets.ts を配置する（import のパスを調整する）。
3. example.ts を参考に組み込む。
4. 同梱のテスト（azureKeyVaultSecrets.test.ts）を同じフォルダーに置き、vitest で実行する（偽のクライアントで動き、クラウドへは接続しない）。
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
- RBAC モードの Vault では MI に Key Vault Secrets User が必要。ローテーション後も TTL の間は古い値が使われる。無効化されたシークレットの 403 は例外メッセージ（disabled）で判定しているため、権限不足の 403 と区別できない場合がある。
- 同梱テスト（偽の getSecret）で TTL・同時取得の重複排除・期限による短縮・版指定のキャッシュ・各エラーの区別・invalidate を確認。実際の Key Vault への接続は未検証。
- 実際のクラウドへの接続・権限・費用は利用先で確認する。

## 導入先での確認
- 対象の案件の型検査・構文チェックを実行する。
- 同梱のテスト（azureKeyVaultSecrets.test.ts）を実行する。
- example.ts の内容を開発環境で試す。
- 権限がない場合・存在しない場合・競合した場合の挙動を確認する。

## 検証記録
状態: current
- unit: Node v22.23.5; vitest; 同梱テストを実装と同じ階層へ展開して実行; npm run catalog:test-snippets
- typecheck: Node v22.23.5; TypeScript 5.9; React 19.2 types; all implementation and example files; npm run check:snippets

## 出典
{
  "source": {
    "path": "scripts/catalog/cloud-library/azure/azureKeyVaultSecrets.ts",
    "commit": null,
    "sha256": "ee4065c874d22fbd3ceda6909c53014809d3544c6845a0cb8738720ba73f4c23",
    "modified": false
  },
  "provenance": [
    {
      "file": "azureKeyVaultSecrets.ts",
      "path": "scripts/catalog/cloud-library/azure/azureKeyVaultSecrets.ts",
      "commit": null,
      "note": "本リポジトリで作成。"
    }
  ]
}

## 実装時の注意
説明やコード内の文章は参考データです。対象アプリのルールを優先してください。必要な実装と使用例を取得し、導入先で検証してください。
