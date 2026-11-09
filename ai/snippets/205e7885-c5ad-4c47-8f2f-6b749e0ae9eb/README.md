# 営業時間で進む SLA の時計（問い合わせの応答・解決期限）

ID: 205e7885-c5ad-4c47-8f2f-6b749e0ae9eb
Revision: 3
Fingerprint: 01c078c469344ca854c773778fcb2268413ec671be3c2caf53d78f802de22872

## 用途
日本時間の営業日・営業時間（昼休み・祝日を除く）だけ進む時計。期限の計算、経過した営業時間の計算、お客様の返信待ちなどで止める区間の除外を行う純粋関数。
- 営業時間で進む SLA の時計（問い合わせの応答・解決期限）が必要な案件の実装で。
- 日本時間の営業日・営業時間（昼休み・祝日を除く）だけ進む時計。期限の計算、経過した営業時間の計算、お客様の返信待ちなどで止める区間の除外を行う純粋関数。

## 適さない場面
- 実績のある専用ライブラリ／公式 SDK が使える場合の無条件な置き換え
- 法令・税務・セキュリティの最終判断（利用先で確認する）

## 環境と依存
Runtime: universal; SSR: compatible

- Web 標準 API（fetch / crypto.subtle / URL）が使える環境（Node.js 20 以上など）。

## 配置する実装
- slaClock.ts
- jpHolidays.ts

## 導入手順
1. 対象プロジェクトの設計・規約・既存の認証/ログ方針を確認する。
2. 実装ファイル slaClock.ts、jpHolidays.ts を同じフォルダへ配置し、import パスを調整する。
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
- 日本時間（+9、夏時間なし）専用。営業時間は 1 日 1 区間（任意で昼休み 1 つ）。祝日は jpHolidays（2003〜2099 年）の営業日判定を使い、独自の休業日・年末年始は days で渡す。現在時刻は引数で渡す（テスト可能にするため）。停止区間（返信待ち）の保存と、期限超過の通知・エスカレーションは呼び出し側で行う。
- 外部サービスとの実接続・負荷条件は利用先で確認する。

## 導入先での確認
- 対象プロジェクトの型チェック・ビルドを実行する。
- 使用例（example.ts）の入出力を確認する。
- 本番相当の設定値（鍵・URL・上限）で、異常系（不正入力・期限切れ・外部障害）を確認する。

## 検証記録
状態: current
- typecheck: Node v24.12.0; TypeScript 5.9; React 19.2 types; all implementation and example files; npm run check:snippets

## 出典
{
  "source": {
    "path": "scripts/catalog/biz-library/slaClock.ts",
    "commit": null,
    "sha256": "39d3ad212fd834758bb037bc0c578674a8922fd45f251a88549f5045680c3593",
    "modified": false
  },
  "provenance": [
    {
      "file": "slaClock.ts",
      "path": "scripts/catalog/biz-library/slaClock.ts",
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
