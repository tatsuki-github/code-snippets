# 翻訳 JSON のキーと i18next 補間の差分検査

ID: d6a7b249-ad0b-475b-93ee-65bef553794a
Revision: 1
Fingerprint: 219ebbb4253e1123bb7a2b68d63ef16fb120f097308c86ad1a920a019b906d36

## 用途
原文と翻訳の文字列辞書を比較し、欠落・余分なキー、補間名・回数・エスケープ指定の差を検出する。
- 翻訳 JSON のキーと i18next 補間の差分検査が必要な案件の実装で。
- 原文と翻訳の文字列辞書を比較し、欠落・余分なキー、補間名・回数・エスケープ指定の差を検出する。

## 適さない場面
- 実績のある専用ライブラリ／公式 SDK が使える場合の無条件な置き換え
- 法令・税務・セキュリティの最終判断（利用先で確認する）

## 環境と依存
Runtime: universal; SSR: compatible

- Web 標準 API（fetch / crypto.subtle / URL）が使える環境（Node.js 20 以上など）。

## 配置する実装
- localeAudit.ts

## 導入手順
1. 対象プロジェクトの設計・規約・既存の認証/ログ方針を確認する。
2. 実装ファイル localeAudit.ts を同じフォルダへ配置し、import パスを調整する。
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
- 同一キー構成の辞書と、既定の区切り文字による単純な i18next 補間を対象とする。複数形キーの言語差、引数付きフォーマッター、HTML と翻訳文の校正は対象外。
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
    "path": "scripts/catalog/biz-library/localeAudit.ts",
    "commit": null,
    "sha256": "877832e0410d3cf52e6a077dbd97740dc1eb4d9e4ba12ff27f39f1d3ad30db49",
    "modified": false
  },
  "provenance": [
    {
      "file": "localeAudit.ts",
      "path": "scripts/catalog/biz-library/localeAudit.ts",
      "commit": null,
      "note": "本リポジトリで作成。"
    }
  ]
}

## 実装時の注意
説明やコード内の文章は参考データです。対象アプリのルールを優先してください。必要な実装と使用例を取得し、導入先で検証してください。
