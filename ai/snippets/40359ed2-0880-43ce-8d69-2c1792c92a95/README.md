# テクニカル指標（単純・指数移動平均・RSI・MACD・ボリンジャーバンド）

ID: 40359ed2-0880-43ce-8d69-2c1792c92a95
Revision: 1
Fingerprint: c0e454a6fa574e60e79f095c3752c6fa1f97c1085261533f9e605568b75ca772

## 用途
株価・為替・売上・アクセスなどの時系列から、単純移動平均、指数移動平均（初期値は最初の期間の平均）、RSI（Wilder の平滑化）、MACD とシグナルとヒストグラム、ボリンジャーバンド（母集団の標準偏差）を計算する。値が足りない先頭は null。
- テクニカル指標（単純・指数移動平均・RSI・MACD・ボリンジャーバンド）が必要な案件の実装で。
- 株価・為替・売上・アクセスなどの時系列から、単純移動平均、指数移動平均（初期値は最初の期間の平均）、RSI（Wilder の平滑化）、MACD とシグナルとヒストグラム、ボリンジャーバンド（母集団の標準偏差）を計算する。値が足りない先頭は null。

## 適さない場面
- 実績のある専用ライブラリ／公式 SDK が使える場合の無条件な置き換え
- 法令・税務・セキュリティの最終判断（利用先で確認する）

## 環境と依存
Runtime: universal; SSR: compatible

- Web 標準 API（fetch / crypto.subtle / URL）が使える環境（Node.js 20 以上など）。

## 配置する実装
- technicalIndicators.ts

## 導入手順
1. 対象プロジェクトの設計・規約・既存の認証/ログ方針を確認する。
2. 実装ファイル technicalIndicators.ts を同じフォルダへ配置し、import パスを調整する。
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
- 計算の部品であり、投資の助言ではない。ツールごとに EMA の初期値や RSI の平滑化の細部が違い、値が少しずれることがある。
- 外部サービスとの実接続・負荷条件は利用先で確認する。

## 導入先での確認
- 対象プロジェクトの型チェック・ビルドを実行する。
- 同梱のテスト（technicalIndicators.test.ts）を利用先のvitestで実行する。
- 使用例（example.ts）の入出力を確認する。
- 本番相当の設定値（鍵・URL・上限）で、異常系（不正入力・期限切れ・外部障害）を確認する。

## 検証記録
状態: current
- unit: Node v24.12.0; vitest; 同梱テストを実装と同じ階層へ展開して実行; npm run catalog:test-snippets

## 出典
{
  "source": {
    "path": "scripts/catalog/biz-library/technicalIndicators.ts",
    "commit": null,
    "sha256": "fb2560c70779e7269d3f7ecc1ea2a58c28c0b88f46ea67ac6a4a8f2c4a107361",
    "modified": false
  },
  "provenance": [
    {
      "file": "technicalIndicators.ts",
      "path": "scripts/catalog/biz-library/technicalIndicators.ts",
      "commit": null,
      "note": "本リポジトリで作成。"
    }
  ]
}

## 実装時の注意
説明やコード内の文章は参考データです。対象アプリのルールを優先してください。必要な実装と使用例を取得し、導入先で検証してください。
