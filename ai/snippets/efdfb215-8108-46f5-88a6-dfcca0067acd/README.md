# 日本の祝日判定・営業日計算

ID: efdfb215-8108-46f5-88a6-dfcca0067acd
Revision: 7
Fingerprint: 1b4e8832ee871c26beaef7c7409654d2cd373e0be5bfaf8ffd4bd3f233e49c02

## 用途
2003〜2099 年の祝日（振替休日・国民の休日・特例）判定と営業日加減算、月末営業日補正。月末にそろえる月の加算（有効期限・契約期間）と、時刻から日本時間の日付への変換つき。
- 日本の祝日判定・営業日計算が必要な案件の実装で。
- 2003〜2099 年の祝日（振替休日・国民の休日・特例）判定と営業日加減算、月末営業日補正。月末にそろえる月の加算（有効期限・契約期間）と、時刻から日本時間の日付への変換つき。

## 適さない場面
- 実績のある専用ライブラリ／公式 SDK が使える場合の無条件な置き換え
- 法令・税務・セキュリティの最終判断（利用先で確認する）

## 環境と依存
Runtime: universal; SSR: compatible

- Web 標準 API（fetch / crypto.subtle / URL）が使える環境（Node.js 20 以上など）。

## 配置する実装
- jpHolidays.ts

## 導入手順
1. 対象プロジェクトの設計・規約・既存の認証/ログ方針を確認する。
2. 実装ファイル jpHolidays.ts を同じフォルダへ配置し、import パスを調整する。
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
- 法改正や臨時の祝日は反映されない（2026 年までの公表分と照合済み）。年末年始・会社休日は引数で指定する（支払期日の計算は yearEnd: true で 12/29〜1/3 も避ける）。2100 年以降は例外。
- 外部サービスとの実接続・負荷条件は利用先で確認する。

## 導入先での確認
- 対象プロジェクトの型チェック・ビルドを実行する。
- 同梱のテスト（jpHolidays.test.ts）を利用先のvitestで実行する。
- 使用例（example.ts）の入出力を確認する。
- 本番相当の設定値（鍵・URL・上限）で、異常系（不正入力・期限切れ・外部障害）を確認する。

## 検証記録
状態: current
- typecheck: Node v24.12.0; TypeScript 5.9; React 19.2 types; all implementation and example files; npm run check:snippets
- unit: Node v24.12.0; vitest; 同梱テストを実装と同じ階層へ展開して実行; npm run catalog:test-snippets

## 出典
{
  "source": {
    "path": "scripts/catalog/biz-library/jpHolidays.ts",
    "commit": null,
    "sha256": "a125f636f80bd6a81a264c2075305ea7401fd6577dd11d74a62e6ccd6e9181ae",
    "modified": false
  },
  "provenance": [
    {
      "file": "jpHolidays.ts",
      "path": "scripts/catalog/biz-library/jpHolidays.ts",
      "commit": null,
      "note": "本リポジトリで作成。"
    }
  ]
}

## 実装時の注意
説明やコード内の文章は参考データです。対象アプリのルールを優先してください。必要な実装と使用例を取得し、導入先で検証してください。
