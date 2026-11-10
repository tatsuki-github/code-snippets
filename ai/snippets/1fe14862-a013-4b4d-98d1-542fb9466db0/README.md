# Terraform Plan JSON の削除・置換・管理解除レビュー判定

ID: 1fe14862-a013-4b4d-98d1-542fb9466db0
Revision: 1
Fingerprint: 09b1c5b2cacff3e8edbfa73374210369aac78749c2a412f13a90418b7258b002

## 用途
Terraform の plan JSON から削除、置換、管理解除、エラーや未完了を抽出する。リソース属性値を出力しない。
- Terraform Plan JSON の削除・置換・管理解除レビュー判定が必要な案件の実装で。
- Terraform の plan JSON から削除、置換、管理解除、エラーや未完了を抽出する。リソース属性値を出力しない。

## 適さない場面
- 実績のある専用ライブラリ／公式 SDK が使える場合の無条件な置き換え
- 法令・税務・セキュリティの最終判断（利用先で確認する）

## 環境と依存
Runtime: universal; SSR: compatible

- Web 標準 API（fetch / crypto.subtle / URL）が使える環境（Node.js 20 以上など）。

## 配置する実装
- terraformPlanGate.ts

## 導入手順
1. 対象プロジェクトの設計・規約・既存の認証/ログ方針を確認する。
2. 実装ファイル terraformPlanGate.ts を同じフォルダへ配置し、import パスを調整する。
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
- Terraform Plan JSON 形式 1.x が対象。レビュー要否を返す。apply の実行、変更の承認、全属性や権限の安全性評価は利用先の責務。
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
    "path": "scripts/catalog/biz-library/terraformPlanGate.ts",
    "commit": null,
    "sha256": "c9557acdf1a4450a9e187e95530d672763be12d4b25dc212a433a36ad0cc9975",
    "modified": false
  },
  "provenance": [
    {
      "file": "terraformPlanGate.ts",
      "path": "scripts/catalog/biz-library/terraformPlanGate.ts",
      "commit": null,
      "note": "本リポジトリで作成。"
    }
  ]
}

## 実装時の注意
説明やコード内の文章は参考データです。対象アプリのルールを優先してください。必要な実装と使用例を取得し、導入先で検証してください。
