# 不正検知のベロシティルール（時間窓での回数・合計金額・異なる値の数・review と block の判定）

ID: a281ed37-259e-4ab8-a2f0-412dc32be71b
Revision: 1
Fingerprint: 8ad26e4ec318295f9c633fbcb7c3e9354d414ab0258d354611a9a679c6200a3e

## 用途
同じカード・IP・端末・ユーザーからの試行を時間窓で数え、回数・合計金額・異なる値の種類数がしきい値を超えたら review か block を返す。複数ルールの合成（block 優先）と古い記録の掃除に対応する。
- 不正検知のベロシティルール（時間窓での回数・合計金額・異なる値の数・review と block の判定）が必要な案件の実装で。
- 同じカード・IP・端末・ユーザーからの試行を時間窓で数え、回数・合計金額・異なる値の種類数がしきい値を超えたら review か block を返す。複数ルールの合成（block 優先）と古い記録の掃除に対応する。

## 適さない場面
- 実績のある専用ライブラリ／公式 SDK が使える場合の無条件な置き換え
- 法令・税務・セキュリティの最終判断（利用先で確認する）

## 環境と依存
Runtime: universal; SSR: compatible

- Web 標準 API（fetch / crypto.subtle / URL）が使える環境（Node.js 20 以上など）。

## 配置する実装
- velocityRules.ts

## 導入手順
1. 対象プロジェクトの設計・規約・既存の認証/ログ方針を確認する。
2. 実装ファイル velocityRules.ts を同じフォルダへ配置し、import パスを調整する。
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
- メモリ版は単一プロセス用（複数台では Redis などへ）。ルールのしきい値は事業ごとに調整が必要で、機械学習による判定は含まない。誤検知の救済（問い合わせ導線）を用意する。
- 外部サービスとの実接続・負荷条件は利用先で確認する。

## 導入先での確認
- 対象プロジェクトの型チェック・ビルドを実行する。
- 同梱のテスト（velocityRules.test.ts）を利用先のvitestで実行する。
- 使用例（example.ts）の入出力を確認する。
- 本番相当の設定値（鍵・URL・上限）で、異常系（不正入力・期限切れ・外部障害）を確認する。

## 検証記録
状態: current
- unit: Node v24.12.0; vitest; 同梱テストを実装と同じ階層へ展開して実行; npm run catalog:test-snippets

## 出典
{
  "source": {
    "path": "scripts/catalog/biz-library/velocityRules.ts",
    "commit": null,
    "sha256": "0a9d4e5ca59ca82c5513a000242f39f84cfc0839ddd0f247e4cf36e7294e308c",
    "modified": false
  },
  "provenance": [
    {
      "file": "velocityRules.ts",
      "path": "scripts/catalog/biz-library/velocityRules.ts",
      "commit": null,
      "note": "本リポジトリで作成。"
    }
  ]
}

## 実装時の注意
説明やコード内の文章は参考データです。対象アプリのルールを優先してください。必要な実装と使用例を取得し、導入先で検証してください。
