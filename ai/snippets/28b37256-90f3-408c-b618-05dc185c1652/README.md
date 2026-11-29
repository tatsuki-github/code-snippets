# ファイル保管（本体は Azure Blob・メタデータは Cosmos DB：アップロード・直接アップロード・期限つきダウンロード・持ち主の確認）

ID: 28b37256-90f3-408c-b618-05dc185c1652
Revision: 2
Fingerprint: ae0edf704cc11430fb0fb9d55cd8ef60fde368fb8bb14cfb5e4c80dd1f7d8f9f

## 用途
Blob Storage にファイルの本体、Cosmos DB に記録（持ち主・名前・サイズ・状態）を置く定番構成の薄い層。azureBlobClient と azureCosmosClient（どちらも接続文字列・依存なし）を同梱する。サーバー経由のアップロード（Cosmos の保存に失敗したら Blob を消して巻き戻す）、ブラウザから直接アップロードさせる SAS URL の発行と完了確認（pending → active・実際のサイズを再検証）、持ち主だけへの期限つきダウンロード URL（他人の id は 404）、一覧、削除、サイズ上限・形式の許可リスト、ファイル名の無害化を備える。
- ファイル保管（本体は Azure Blob・メタデータは Cosmos DB：アップロード・直接アップロード・期限つきダウンロード・持ち主の確認）が必要な案件の実装で。
- Blob Storage にファイルの本体、Cosmos DB に記録（持ち主・名前・サイズ・状態）を置く定番構成の薄い層。azureBlobClient と azureCosmosClient（どちらも接続文字列・依存なし）を同梱する。サーバー経由のアップロード（Cosmos の保存に失敗したら Blob を消して巻き戻す）、ブラウザから直接アップロードさせる SAS URL の発行と完了確認（pending → active・実際のサイズを再検証）、持ち主だけへの期限つきダウンロード URL（他人の id は 404）、一覧、削除、サイズ上限・形式の許可リスト、ファイル名の無害化を備える。

## 適さない場面
- 実績のある専用ライブラリ／公式 SDK が使える場合の無条件な置き換え
- 法令・税務・セキュリティの最終判断（利用先で確認する）

## 環境と依存
Runtime: universal; SSR: compatible

- Web 標準 API（fetch / crypto.subtle / URL）が使える環境（Node.js 20 以上など）。

## 配置する実装
- azureFileStore.ts
- azureBlobClient.ts
- azureCosmosClient.ts

## 導入手順
1. 対象プロジェクトの設計・規約・既存の認証/ログ方針を確認する。
2. 実装ファイル azureFileStore.ts、azureBlobClient.ts、azureCosmosClient.ts を同じフォルダへ配置し、import パスを調整する。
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
- ownerId は必ず認証済みのセッションから取り、リクエストの値をそのまま使わない（他人のファイルの読み書きになる）。Cosmos のコンテナのパーティションキーは /ownerId で作る。直接アップロードは完了確認（completeUpload）を呼ぶまで active にならず、呼ばれない pending の記録と Blob は残るため、期限切れの掃除（定期ジョブ）を利用先で用意する。ブラウザからの直接アップロードにはストレージアカウントの CORS 設定が必要。ウイルス検査・画像の変換・暗号化は含まない。接続文字列（キー）の扱いは azureBlobClient・azureCosmosClient の注意に従う。
- 外部サービスとの実接続・負荷条件は利用先で確認する。

## 導入先での確認
- 対象プロジェクトの型チェック・ビルドを実行する。
- 同梱のテスト（azureFileStore.test.ts）を利用先のvitestで実行する。
- 使用例（example.ts）の入出力を確認する。
- 本番相当の設定値（鍵・URL・上限）で、異常系（不正入力・期限切れ・外部障害）を確認する。

## 検証記録
状態: current
- typecheck: Node v24.12.0; TypeScript 5.9; React 19.2 types; all implementation and example files; npm run check:snippets

## 出典
{
  "source": {
    "path": "scripts/catalog/pc-library/azureFileStore.ts",
    "commit": null,
    "sha256": "777987542b5ad195a063e008b757c608f3905054a9c608bd6cab01f83032ca64",
    "modified": false
  },
  "provenance": [
    {
      "file": "azureFileStore.ts",
      "path": "scripts/catalog/pc-library/azureFileStore.ts",
      "commit": null,
      "note": "本リポジトリで作成。"
    },
    {
      "file": "azureBlobClient.ts",
      "path": "scripts/catalog/pc-library/azureBlobClient.ts",
      "commit": null,
      "note": "本リポジトリで作成。"
    },
    {
      "file": "azureCosmosClient.ts",
      "path": "scripts/catalog/pc-library/azureCosmosClient.ts",
      "commit": null,
      "note": "本リポジトリで作成。"
    }
  ]
}

## 実装時の注意
説明やコード内の文章は参考データです。対象アプリのルールを優先してください。必要な実装と使用例を取得し、導入先で検証してください。
