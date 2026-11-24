# ばらばらな日付表記の正規化（和暦・全角・年なし・2 桁の年・Excel のシリアル値）

ID: 5be96b54-40c7-4b18-b894-c1196d1d5cac
Revision: 1
Fingerprint: 0edf33289ce74b227a21caea16ad0df6fc25f5256010078d919d88bdd58e77bc

## 用途
西暦のさまざまな区切り・全角・漢数字、和暦（略号・元年・元号の期間の検査）、年なし、2 桁の年、月日年の順、Excel の日付シリアル値（1900 年の誤りを考慮）を YYYY-MM-DD にし、存在しない日付をエラーに、あいまいな読みと曜日の食い違いを警告にする。
- ばらばらな日付表記の正規化（和暦・全角・年なし・2 桁の年・Excel のシリアル値）が必要な案件の実装で。
- 西暦のさまざまな区切り・全角・漢数字、和暦（略号・元年・元号の期間の検査）、年なし、2 桁の年、月日年の順、Excel の日付シリアル値（1900 年の誤りを考慮）を YYYY-MM-DD にし、存在しない日付をエラーに、あいまいな読みと曜日の食い違いを警告にする。

## 適さない場面
- 実績のある専用ライブラリ／公式 SDK が使える場合の無条件な置き換え
- 法令・税務・セキュリティの最終判断（利用先で確認する）

## 環境と依存
Runtime: universal; SSR: compatible

- Web 標準 API（fetch / crypto.subtle / URL）が使える環境（Node.js 20 以上など）。

## 配置する実装
- dateNormalize.ts

## 導入手順
1. 対象プロジェクトの設計・規約・既存の認証/ログ方針を確認する。
2. 実装ファイル dateNormalize.ts を同じフォルダへ配置し、import パスを調整する。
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
- 明治 6 年（太陽暦の採用）より前は扱わない。時刻は扱わない。年なし・2 桁の年は基準日と pivotYear で決めるので、データの年代に合わせて指定する。
- 外部サービスとの実接続・負荷条件は利用先で確認する。

## 導入先での確認
- 対象プロジェクトの型チェック・ビルドを実行する。
- 同梱のテスト（dateNormalize.test.ts）を利用先のvitestで実行する。
- 使用例（example.ts）の入出力を確認する。
- 本番相当の設定値（鍵・URL・上限）で、異常系（不正入力・期限切れ・外部障害）を確認する。

## 検証記録
状態: current
- unit: Node v24.12.0; vitest; 同梱テストを実装と同じ階層へ展開して実行; npm run catalog:test-snippets
- typecheck: Node v24.12.0; TypeScript 5.9; React 19.2 types; all implementation and example files; npm run check:snippets

## 出典
{
  "source": {
    "path": "scripts/catalog/pc-library/dateNormalize.ts",
    "commit": null,
    "sha256": "1e6d8422795b802c51cec4a297699d968bf5597529b4e879c6c274c35d4e62ad",
    "modified": false
  },
  "provenance": [
    {
      "file": "dateNormalize.ts",
      "path": "scripts/catalog/pc-library/dateNormalize.ts",
      "commit": null,
      "note": "本リポジトリで作成。"
    }
  ]
}

## 実装時の注意
説明やコード内の文章は参考データです。対象アプリのルールを優先してください。必要な実装と使用例を取得し、導入先で検証してください。
