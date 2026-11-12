# 月額料金の日割りと解約予告（月極駐車場・賃貸・サブスクの月の途中の開始・解約）

ID: 179a9b1d-0a80-4662-aa51-c24e92875be3
Revision: 2
Fingerprint: f718ba51903363d43b3e2a1e488d8e8f57792ff5216c772867ffeeaa4e599b38

## 用途
期間を月ごとに分け、端の月だけ月額を暦日数（または 30 日）で日割りし、丸ごとの月は月額にする。解約の申し出日と予告期間（n か月・n 日、月末解約）から最短の解約日を求め、希望日を検査する純粋関数。
- 月額料金の日割りと解約予告（月極駐車場・賃貸・サブスクの月の途中の開始・解約）が必要な案件の実装で。
- 期間を月ごとに分け、端の月だけ月額を暦日数（または 30 日）で日割りし、丸ごとの月は月額にする。解約の申し出日と予告期間（n か月・n 日、月末解約）から最短の解約日を求め、希望日を検査する純粋関数。

## 適さない場面
- 実績のある専用ライブラリ／公式 SDK が使える場合の無条件な置き換え
- 法令・税務・セキュリティの最終判断（利用先で確認する）

## 環境と依存
Runtime: universal; SSR: compatible

- Web 標準 API（fetch / crypto.subtle / URL）が使える環境（Node.js 20 以上など）。

## 配置する実装
- proration.ts
- money.ts
- jpHolidays.ts

## 導入手順
1. 対象プロジェクトの設計・規約・既存の認証/ログ方針を確認する。
2. 実装ファイル proration.ts、money.ts、jpHolidays.ts を同じフォルダへ配置し、import パスを調整する。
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
- 日割りの基準（暦日数か 30 日か、端数の丸め、開始日・解約日を含むか）は契約書に合わせて指定する（既定は暦日数・切り捨て・両端を含む）。丸めは月ごとに 1 回。日付は日本時間の暦の日付で渡す（toJstDate）。消費税・保証金・前払いの扱いは呼び出し側で決める。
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
    "path": "scripts/catalog/biz-library/proration.ts",
    "commit": null,
    "sha256": "efa5d046dcd2fd920e4bf70b585eaa62a1739bdc0c2b64608386cca99c154ba2",
    "modified": false
  },
  "provenance": [
    {
      "file": "proration.ts",
      "path": "scripts/catalog/biz-library/proration.ts",
      "commit": null,
      "note": "本リポジトリで作成。"
    },
    {
      "file": "money.ts",
      "path": "scripts/catalog/biz-library/money.ts",
      "commit": null,
      "note": "本リポジトリで作成。"
    },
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
