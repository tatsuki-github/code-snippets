# Databricks SQL の問い合わせクライアント（Statement Execution API・名前つきパラメーター・完了待ち・分割結果）

ID: 5340bf88-d711-46ef-8e00-22bbe574b734
Revision: 2
Fingerprint: a303898502e84ea53d94024216d7434e09c65478e23ec22df4d582db4c9bde1d

## 用途
アプリや API サーバーから Databricks の SQL ウェアハウスへ問い合わせる。値を名前つきパラメーターで渡し、完了まで待ち、分割された結果をすべて読み、列の型に合わせて値を直す。時間切れでは実行を取り消す。gold 層の集計を管理画面や API で返す用途に使う。
- Databricks SQL の問い合わせクライアント（Statement Execution API・名前つきパラメーター・完了待ち・分割結果）が必要な案件の実装で。
- アプリや API サーバーから Databricks の SQL ウェアハウスへ問い合わせる。値を名前つきパラメーターで渡し、完了まで待ち、分割された結果をすべて読み、列の型に合わせて値を直す。時間切れでは実行を取り消す。gold 層の集計を管理画面や API で返す用途に使う。

## 適さない場面
- 実績のある専用ライブラリ／公式 SDK が使える場合の無条件な置き換え
- 法令・税務・セキュリティの最終判断（利用先で確認する）

## 環境と依存
Runtime: universal; SSR: compatible

- Web 標準 API（fetch / crypto.subtle / URL）が使える環境（Node.js 20 以上など）。

## 配置する実装
- databricksSql.ts

## 導入手順
1. 対象プロジェクトの設計・規約・既存の認証/ログ方針を確認する。
2. 実装ファイル databricksSql.ts を同じフォルダへ配置し、import パスを調整する。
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
- 実際の Databricks ワークスペースとの接続は未検証（API の仕様に基づき fetch のモックで検証）。結果は一括（INLINE・最大 25 MiB）で受け取るので、大きな結果は rowLimit で絞るか集計してから読む。表名・列名はパラメーターにできないため、固定の文字列だけを使う。BIGINT が安全な整数の範囲を超える場合と DECIMAL は文字列で返る。ウェアハウスが停止中だと起動を待つので、timeoutMs を余裕をもって決める。
- 外部サービスとの実接続・負荷条件は利用先で確認する。

## 導入先での確認
- 対象プロジェクトの型チェック・ビルドを実行する。
- 同梱のテスト（databricksSql.test.ts）を利用先のvitestで実行する。
- 使用例（example.ts）の入出力を確認する。
- 本番相当の設定値（鍵・URL・上限）で、異常系（不正入力・期限切れ・外部障害）を確認する。

## 検証記録
状態: current
- typecheck: Node v22.23.4; TypeScript 5.9; React 19.2 types; all implementation and example files; npm run check:snippets
- unit: Node v22.23.4; vitest; 同梱テストを実装と同じ階層へ展開して実行; npm run catalog:test-snippets

## 出典
{
  "source": {
    "path": "scripts/catalog/biz-library/databricksSql.ts",
    "commit": null,
    "sha256": "3dc7f769a280b5a6c9c8037c0bd17e9909169f0a31228ecade02f75acb9cf2f2",
    "modified": false
  },
  "provenance": [
    {
      "file": "databricksSql.ts",
      "path": "scripts/catalog/biz-library/databricksSql.ts",
      "commit": null,
      "note": "本リポジトリで作成。"
    }
  ]
}

## 実装時の注意
説明やコード内の文章は参考データです。対象アプリのルールを優先してください。必要な実装と使用例を取得し、導入先で検証してください。
