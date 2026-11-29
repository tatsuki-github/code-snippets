# BACnet 16段優先順位の解除シミュレーション

ID: 5e9b4873-32ca-4796-b4d7-ed7573c84894
Revision: 2
Fingerprint: 06f20b9edb7ac7362a30748250d2a67a85c415e2b945da87706f1d8eda26c75e

## 用途
BACnetの優先順位配列から有効値を求め、上位の解除で下位の値へ戻る動作を再現します。
- BACnet 16段優先順位の解除シミュレーションが必要な案件の実装で。
- BACnetの優先順位配列から有効値を求め、上位の解除で下位の値へ戻る動作を再現します。

## 適さない場面
- 実績のある専用ライブラリ／公式 SDK が使える場合の無条件な置き換え
- 法令・税務・セキュリティの最終判断（利用先で確認する）

## 環境と依存
Runtime: universal; SSR: compatible

- Web 標準 API（fetch / crypto.subtle / URL）が使える環境（Node.js 20 以上など）。

## 配置する実装
- bacnetPrioritySimulation.ts

## 導入手順
1. 対象プロジェクトの設計・規約・既存の認証/ログ方針を確認する。
2. 実装ファイル bacnetPrioritySimulation.ts を同じフォルダへ配置し、import パスを調整する。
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
- 数値コマンドのローカルシミュレーションです。機器へ送信せず、予約優先度6には外部の操作を適用しません。
- 外部サービスとの実接続・負荷条件は利用先で確認する。

## 導入先での確認
- 対象プロジェクトの型チェック・ビルドを実行する。
- 同梱のテスト（bacnetPrioritySimulation.test.ts）を利用先のvitestで実行する。
- 使用例（example.ts）の入出力を確認する。
- 本番相当の設定値（鍵・URL・上限）で、異常系（不正入力・期限切れ・外部障害）を確認する。

## 検証記録
状態: current
- unit: Node v24.12.0; vitest; 同梱テストを実装と同じ階層へ展開して実行; npm run catalog:test-snippets

## 出典
{
  "source": {
    "path": "scripts/catalog/biz-library/bacnetPrioritySimulation.ts",
    "commit": null,
    "sha256": "7a2d4eae09ba8c4ea7bcc34e1600b2355902877d37a0d8b5ab32f4d89e42d6ef",
    "modified": false
  },
  "provenance": [
    {
      "file": "bacnetPrioritySimulation.ts",
      "path": "scripts/catalog/biz-library/bacnetPrioritySimulation.ts",
      "commit": null,
      "note": "本リポジトリで作成。"
    }
  ]
}

## 実装時の注意
説明やコード内の文章は参考データです。対象アプリのルールを優先してください。必要な実装と使用例を取得し、導入先で検証してください。
