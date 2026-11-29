# 電話AI予約の仮押さえと期限切れ競合検査

ID: 35985e4b-4d2a-4a90-ac2a-cd0016e8acf8
Revision: 2
Fingerprint: f6c28d7162c7f8ee489352917f373e98b6fccd7131797949a45f37a08d4f2e84

## 用途
同じ枠を複数の通話が予約しないよう、確定枠と有効な仮押さえを照合します。
- 電話AI予約の仮押さえと期限切れ競合検査が必要な案件の実装で。
- 同じ枠を複数の通話が予約しないよう、確定枠と有効な仮押さえを照合します。

## 適さない場面
- 実績のある専用ライブラリ／公式 SDK が使える場合の無条件な置き換え
- 法令・税務・セキュリティの最終判断（利用先で確認する）

## 環境と依存
Runtime: universal; SSR: compatible

- Web 標準 API（fetch / crypto.subtle / URL）が使える環境（Node.js 20 以上など）。

## 配置する実装
- voiceBookingHold.ts

## 導入手順
1. 対象プロジェクトの設計・規約・既存の認証/ログ方針を確認する。
2. 実装ファイル voiceBookingHold.ts を同じフォルダへ配置し、import パスを調整する。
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
- 時刻はUTCのミリ秒です。検索と仮押さえは同じトランザクションで実行し、空き枠確定後にカレンダーを更新します。
- 外部サービスとの実接続・負荷条件は利用先で確認する。

## 導入先での確認
- 対象プロジェクトの型チェック・ビルドを実行する。
- 同梱のテスト（voiceBookingHold.test.ts）を利用先のvitestで実行する。
- 使用例（example.ts）の入出力を確認する。
- 本番相当の設定値（鍵・URL・上限）で、異常系（不正入力・期限切れ・外部障害）を確認する。

## 検証記録
状態: current
- unit: Node v24.12.0; vitest; 同梱テストを実装と同じ階層へ展開して実行; npm run catalog:test-snippets

## 出典
{
  "source": {
    "path": "scripts/catalog/biz-library/voiceBookingHold.ts",
    "commit": null,
    "sha256": "bad6db1130d771c3d71bdb2339dc2b872a8e1a29d9808d70e8ad93ce40e27222",
    "modified": false
  },
  "provenance": [
    {
      "file": "voiceBookingHold.ts",
      "path": "scripts/catalog/biz-library/voiceBookingHold.ts",
      "commit": null,
      "note": "本リポジトリで作成。"
    }
  ]
}

## 実装時の注意
説明やコード内の文章は参考データです。対象アプリのルールを優先してください。必要な実装と使用例を取得し、導入先で検証してください。
