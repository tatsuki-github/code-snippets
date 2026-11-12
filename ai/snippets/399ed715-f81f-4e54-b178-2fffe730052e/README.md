# 個人情報マスキング（LLM 送信前）

ID: 399ed715-f81f-4e54-b178-2fffe730052e
Revision: 3
Fingerprint: cd0449223cf986dd8b6ec6408de3773ecba17b7dceb1bd43ae207a43d406ca0a

## 用途
メール・電話・カード（Luhn）・マイナンバー（検査用数字）をプレースホルダーへ置換し、応答で復元する。
- 個人情報マスキング（LLM 送信前）が必要な案件の実装で。
- メール・電話・カード（Luhn）・マイナンバー（検査用数字）をプレースホルダーへ置換し、応答で復元する。

## 適さない場面
- 実績のある専用ライブラリ／公式 SDK が使える場合の無条件な置き換え
- 法令・税務・セキュリティの最終判断（利用先で確認する）

## 環境と依存
Runtime: universal; SSR: compatible

- Web 標準 API（fetch / crypto.subtle / URL）が使える環境（Node.js 20 以上など）。

## 配置する実装
- piiMask.ts

## 導入手順
1. 対象プロジェクトの設計・規約・既存の認証/ログ方針を確認する。
2. 実装ファイル piiMask.ts を同じフォルダへ配置し、import パスを調整する。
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
- 氏名・住所などの自由記述の個人情報は検出できない。機密性の高い情報はそもそも送らない設計を優先し、完全な匿名化の保証としては使わない。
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
    "path": "scripts/catalog/biz-library/piiMask.ts",
    "commit": null,
    "sha256": "86c01a4718066e8c2ce71020c2c8359414ab4c28432306181bea91d2af164a2a",
    "modified": false
  },
  "provenance": [
    {
      "file": "piiMask.ts",
      "path": "scripts/catalog/biz-library/piiMask.ts",
      "commit": null,
      "note": "本リポジトリで作成。"
    }
  ]
}

## 実装時の注意
説明やコード内の文章は参考データです。対象アプリのルールを優先してください。必要な実装と使用例を取得し、導入先で検証してください。
