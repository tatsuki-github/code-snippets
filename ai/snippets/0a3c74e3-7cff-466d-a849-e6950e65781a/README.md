# QuickBooks Online Batch のbId別部分成功判定

ID: 0a3c74e3-7cff-466d-a849-e6950e65781a
Revision: 1
Fingerprint: 99333340768484b00f1028b7c6b9c469f9d7fc8f4eae51993d64bae2a3829eb7

## 用途
QuickBooks Onlineのバッチ応答を、送信時のbIdで照合して成功・Fault・結果不明に分けます。
- QuickBooks Online Batch のbId別部分成功判定が必要な案件の実装で。
- QuickBooks Onlineのバッチ応答を、送信時のbIdで照合して成功・Fault・結果不明に分けます。

## 適さない場面
- 実績のある専用ライブラリ／公式 SDK が使える場合の無条件な置き換え
- 法令・税務・セキュリティの最終判断（利用先で確認する）

## 環境と依存
Runtime: universal; SSR: compatible

- Web 標準 API（fetch / crypto.subtle / URL）が使える環境（Node.js 20 以上など）。

## 配置する実装
- quickbooksBatch.ts

## 導入手順
1. 対象プロジェクトの設計・規約・既存の認証/ログ方針を確認する。
2. 実装ファイル quickbooksBatch.ts を同じフォルダへ配置し、import パスを調整する。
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
- 1バッチ分を対象にします。成功済みの項目は再送せず、応答欠落・通信失敗は状態を照会してから再試行します。
- 外部サービスとの実接続・負荷条件は利用先で確認する。

## 導入先での確認
- 対象プロジェクトの型チェック・ビルドを実行する。
- 使用例（example.ts）の入出力を確認する。
- 本番相当の設定値（鍵・URL・上限）で、異常系（不正入力・期限切れ・外部障害）を確認する。

## 検証記録
状態: current
- typecheck: Node v24.12.0; TypeScript 5.9; React 19.2 types; all implementation and example files; npm run check:snippets

## 出典
{
  "source": {
    "path": "scripts/catalog/biz-library/quickbooksBatch.ts",
    "commit": null,
    "sha256": "decb2dc6faa694105ab6c7699d63550196c423a56347a3b37c4715fdc651228b",
    "modified": false
  },
  "provenance": [
    {
      "file": "quickbooksBatch.ts",
      "path": "scripts/catalog/biz-library/quickbooksBatch.ts",
      "commit": null,
      "note": "本リポジトリで作成。"
    }
  ]
}

## 実装時の注意
説明やコード内の文章は参考データです。対象アプリのルールを優先してください。必要な実装と使用例を取得し、導入先で検証してください。
