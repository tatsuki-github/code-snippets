# 状態遷移の定義と検証（承認・受注・請求のフロー）

ID: 55dbe692-7b09-4eaa-9ee9-1c7ca8de02c3
Revision: 1
Fingerprint: b9efbeee4fc0c2bc8c24d6c2a4b3f65b21d038dfad97b6357597acdb5e1140e6

## 用途
遷移表をデータで持ち、許可されない遷移・終了状態からの操作・ガード条件の不成立を理由つきで拒否する。定義の検査(到達不能・重複・行き止まり)と Mermaid 図の出力つき。
- 状態遷移の定義と検証（承認・受注・請求のフロー）が必要な案件の実装で。
- 遷移表をデータで持ち、許可されない遷移・終了状態からの操作・ガード条件の不成立を理由つきで拒否する。定義の検査(到達不能・重複・行き止まり)と Mermaid 図の出力つき。

## 適さない場面
- 実績のある専用ライブラリ／公式 SDK が使える場合の無条件な置き換え
- 法令・税務・セキュリティの最終判断（利用先で確認する）

## 環境と依存
Runtime: universal; SSR: compatible

- Web 標準 API（fetch / crypto.subtle / URL）が使える環境（Node.js 20 以上など）。

## 配置する実装
- stateMachine.ts

## 導入手順
1. 対象プロジェクトの設計・規約・既存の認証/ログ方針を確認する。
2. 実装ファイル stateMachine.ts を同じフォルダへ配置し、import パスを調整する。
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
- 遷移の可否を判定するだけで、状態の保存はしない。保存時は UPDATE ... WHERE status = 現在の状態 で競合（二重承認）を防ぎ、更新件数 0 を競合として扱う。ガードは副作用の無い関数にする。定義はテストで validate() を必ず確認する。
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
    "path": "scripts/catalog/biz-library/stateMachine.ts",
    "commit": null,
    "sha256": "be2e13e16ecf9eb7851b410a7645c84ea4285e224820474fdf03b84301830f90",
    "modified": false
  },
  "provenance": [
    {
      "file": "stateMachine.ts",
      "path": "scripts/catalog/biz-library/stateMachine.ts",
      "commit": null,
      "note": "本リポジトリで作成。"
    }
  ]
}

## 実装時の注意
説明やコード内の文章は参考データです。対象アプリのルールを優先してください。必要な実装と使用例を取得し、導入先で検証してください。
