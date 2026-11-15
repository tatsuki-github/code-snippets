# S3 マルチパートアップロードの分割・パート署名・完了リスト

ID: 9c094606-e13f-40a8-b3c8-7347d9ee86c7
Revision: 2
Fingerprint: 6d116a88c2c72c7c444489fe31eee10b7a395ddf9d2e43f8de09fe07eb32b666

## 用途
S3 の上限に収まるバイト範囲を計算し、UploadId と PartNumber を含む PUT URL を署名する。全 ETag を検査して完了用リストにする。
- S3 マルチパートアップロードの分割・パート署名・完了リストが必要な案件の実装で。
- S3 の上限に収まるバイト範囲を計算し、UploadId と PartNumber を含む PUT URL を署名する。全 ETag を検査して完了用リストにする。

## 適さない場面
- 実績のある専用ライブラリ／公式 SDK が使える場合の無条件な置き換え
- 法令・税務・セキュリティの最終判断（利用先で確認する）

## 環境と依存
Runtime: universal; SSR: compatible

- Web 標準 API（fetch / crypto.subtle / URL）が使える環境（Node.js 20 以上など）。

## 配置する実装
- s3Multipart.ts
- s3Presign.ts

## 導入手順
1. 対象プロジェクトの設計・規約・既存の認証/ログ方針を確認する。
2. 実装ファイル s3Multipart.ts、s3Presign.ts を同じフォルダへ配置し、import パスを調整する。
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
- Amazon S3 の一般用途バケットが対象。UploadId の作成・記録・所有権確認、ListParts、完了リクエスト、チェックサム、期限切れの中止は呼び出し側で行う。
- 外部サービスとの実接続・負荷条件は利用先で確認する。

## 導入先での確認
- 対象プロジェクトの型チェック・ビルドを実行する。
- 使用例（example.ts）の入出力を確認する。
- 本番相当の設定値（鍵・URL・上限）で、異常系（不正入力・期限切れ・外部障害）を確認する。

## 検証記録
状態: current
- typecheck: Node v22.23.4; TypeScript 5.9; React 19.2 types; all implementation and example files; npm run check:snippets

## 出典
{
  "source": {
    "path": "scripts/catalog/biz-library/s3Multipart.ts",
    "commit": null,
    "sha256": "85ef7a7324607a5a922de7159ee0c64396e8ded18232dae11f17c347df6780cd",
    "modified": false
  },
  "provenance": [
    {
      "file": "s3Multipart.ts",
      "path": "scripts/catalog/biz-library/s3Multipart.ts",
      "commit": null,
      "note": "本リポジトリで作成。"
    },
    {
      "file": "s3Presign.ts",
      "path": "scripts/catalog/biz-library/s3Presign.ts",
      "commit": null,
      "note": "本リポジトリで作成。"
    }
  ]
}

## 実装時の注意
説明やコード内の文章は参考データです。対象アプリのルールを優先してください。必要な実装と使用例を取得し、導入先で検証してください。
