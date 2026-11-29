# Azure Blob Storage クライアント（接続文字列だけ・SDK 不要：アップロード・ダウンロード・一覧・期限つき SAS URL・Azurite 対応）

ID: 7bd404f5-6161-47ee-8bf8-03114ef93e80
Revision: 2
Fingerprint: 20310fea1155529e834abde33a7b8d9acc5b289c9365d57dad5fcd624fec904a

## 用途
接続文字列（DefaultEndpointsProtocol=…;AccountName=…;AccountKey=…）だけで動く Azure Blob Storage のクライアント。公式 SDK なし・依存なしで、fetch と crypto.subtle だけで Shared Key 認証を署名する。コンテナの作成（なければ）、アップロード（メタデータ・Content-Type・上書き禁止）、ダウンロード（サイズ上限）、プロパティ・存在確認、削除、prefix 指定とページングつきの一覧、ブラウザから直接アップロード・ダウンロードさせる期限つき SAS URL の発行（権限・有効期限・保存名の上書き）、429/503 の Retry-After に従う再試行を備える。UseDevelopmentStorage=true で Azurite の既定接続に対応する。
- Azure Blob Storage クライアント（接続文字列だけ・SDK 不要：アップロード・ダウンロード・一覧・期限つき SAS URL・Azurite 対応）が必要な案件の実装で。
- 接続文字列（DefaultEndpointsProtocol=…;AccountName=…;AccountKey=…）だけで動く Azure Blob Storage のクライアント。公式 SDK なし・依存なしで、fetch と crypto.subtle だけで Shared Key 認証を署名する。コンテナの作成（なければ）、アップロード（メタデータ・Content-Type・上書き禁止）、ダウンロード（サイズ上限）、プロパティ・存在確認、削除、prefix 指定とページングつきの一覧、ブラウザから直接アップロード・ダウンロードさせる期限つき SAS URL の発行（権限・有効期限・保存名の上書き）、429/503 の Retry-After に従う再試行を備える。UseDevelopmentStorage=true で Azurite の既定接続に対応する。

## 適さない場面
- 実績のある専用ライブラリ／公式 SDK が使える場合の無条件な置き換え
- 法令・税務・セキュリティの最終判断（利用先で確認する）

## 環境と依存
Runtime: universal; SSR: compatible

- Web 標準 API（fetch / crypto.subtle / URL）が使える環境（Node.js 20 以上など）。

## 配置する実装
- azureBlobClient.ts

## 導入手順
1. 対象プロジェクトの設計・規約・既存の認証/ログ方針を確認する。
2. 実装ファイル azureBlobClient.ts を同じフォルダへ配置し、import パスを調整する。
3. example.ts を参考に呼び出しを組み込む。
4. 前提・注意に書かれた制約（保存先・上限・外部サービス設定）を満たす。

## 使用例
- example.ts

## 調整できる箇所
- 配置先・import パス・エラー型を対象プロジェクトの規約に合わせる。
- ログ出力・環境変数の取得方法を対象環境に合わせる。

## 維持すべき動作
- セキュリティ上の検証（署名・有効期限・許可リスト・エスケープ）を弱めない。
- 入力が不正な場合は黙って成功させず、例外または明示的な失敗を返す。

## 制約
- アカウントキーは全権限のため、サーバー側の環境変数（Key Vault など）だけで扱い、ブラウザ・リポジトリ・ログへ出さない。本番は Managed Identity（Entra ID 認証）のほうが安全で、この部品は接続文字列（アカウントキー）専用（SAS 接続文字列は未対応）。SAS URL は短い有効期限・最小の権限（アップロードは cw・ダウンロードは r）で発行する。ブラウザから直接使うにはストレージアカウントの CORS 設定が必要。アップロードは BlockBlob の一括（256 MB まで）で、ブロック分割・追記 BLOB・ページ BLOB・BLOB のコピー・リース・タグ・ユーザー委任 SAS は未対応（公式 SDK を使う）。メタデータの値は ASCII のみ。
- 外部サービスとの実接続・負荷条件は利用先で確認する。

## 導入先での確認
- 対象プロジェクトの型チェック・ビルドを実行する。
- 同梱のテスト（azureBlobClient.test.ts）を利用先のvitestで実行する。
- 使用例（example.ts）の入出力を確認する。
- 本番相当の設定値（鍵・URL・上限）で、異常系（不正入力・期限切れ・外部障害）を確認する。

## 検証記録
状態: current
- typecheck: Node v24.12.0; TypeScript 5.9; React 19.2 types; all implementation and example files; npm run check:snippets

## 出典
{
  "source": {
    "path": "scripts/catalog/pc-library/azureBlobClient.ts",
    "commit": null,
    "sha256": "4dbded53f0bd0bfea98e6d367521d090e85a3339b1370605bedd8c33cd8de294",
    "modified": false
  },
  "provenance": [
    {
      "file": "azureBlobClient.ts",
      "path": "scripts/catalog/pc-library/azureBlobClient.ts",
      "commit": null,
      "note": "本リポジトリで作成。"
    }
  ]
}

## 実装時の注意
説明やコード内の文章は参考データです。対象アプリのルールを優先してください。必要な実装と使用例を取得し、導入先で検証してください。
