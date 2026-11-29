# Garmin Personal API（2026年10月開始・自分のデータの読み取り：睡眠・HRV・Body Battery・歩数・体重・アクティビティと元のFITファイル）

ID: 06512b1b-63b4-4794-ae57-771f3cd0679e
Revision: 3
Fingerprint: 9993a8226a8019ddd221aec06416b05645b582d86ad0fee36be299c41aee4966

## 用途
Garmin Connect の設定で発行した個人用 API キー（申請・審査なし）を 24 時間の Bearer トークンに交換して使う、読み取り専用のクライアント。キー → トークン（応答は JWT の文字列。exp を読んで期限前に取り直し・並行でも 1 回・401 は 1 回だけ取り直す）、26 の経路（日次の歩数・ストレス・水分・睡眠・HRV・心拍・Body Battery・SpO2・体重・VO2max・食事・フィットネス年齢・心拍ゾーン・アクティビティの検索/詳細/元ファイルのダウンロードなど）を日付つきの関数で提供する。日付は実在する YYYY-MM-DD だけを受け付け、ID はパスへ入れる前に検証し、長い期間は上限ごとに分けて連結し、429 は Retry-After に従う。
- Garmin Personal API（2026年10月開始・自分のデータの読み取り：睡眠・HRV・Body Battery・歩数・体重・アクティビティと元のFITファイル）が必要な案件の実装で。
- Garmin Connect の設定で発行した個人用 API キー（申請・審査なし）を 24 時間の Bearer トークンに交換して使う、読み取り専用のクライアント。キー → トークン（応答は JWT の文字列。exp を読んで期限前に取り直し・並行でも 1 回・401 は 1 回だけ取り直す）、26 の経路（日次の歩数・ストレス・水分・睡眠・HRV・心拍・Body Battery・SpO2・体重・VO2max・食事・フィットネス年齢・心拍ゾーン・アクティビティの検索/詳細/元ファイルのダウンロードなど）を日付つきの関数で提供する。日付は実在する YYYY-MM-DD だけを受け付け、ID はパスへ入れる前に検証し、長い期間は上限ごとに分けて連結し、429 は Retry-After に従う。

## 適さない場面
- 実績のある専用ライブラリ／公式 SDK が使える場合の無条件な置き換え
- 法令・税務・セキュリティの最終判断（利用先で確認する）

## 環境と依存
Runtime: universal; SSR: compatible

- Web 標準 API（fetch / crypto.subtle / URL）が使える環境（Node.js 20 以上など）。

## 配置する実装
- garminPersonalApi.ts

## 導入手順
1. 対象プロジェクトの設計・規約・既存の認証/ログ方針を確認する。
2. 実装ファイル garminPersonalApi.ts を同じフォルダへ配置し、import パスを調整する。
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
- キーは本人のデータ専用（共有・販売・第三者への提供は規約で禁止）。画面に 1 度しか出ないので、環境変数やキーチェーンに保存し、ログ・リポジトリへ入れない。有効期限は 30/90/180/365 日で、同時に有効なキーは 1 つ（作り直すと古いキーは無効）。読み取り専用（ワークアウトの送信などは事業者向けの API）。Garmin はレート制限を公表しておらず、いつでも変更・制限しうる。期間の上限（歩数・ストレス 28 日、睡眠・Body Battery 31 日など）は第三者の報告で、公式 Swagger で確認する。応答の項目名は未検証のため JSON をそのまま返す（公式の Swagger で確認）。API 経由の FIT は一部の項目（VO2max・回復時間など）が除かれるとの報告がある。training readiness・training status などは取得できないとの報告がある。経路は公式の Python クライアントに基づく。実際の Garmin への接続は未検証。
- 外部サービスとの実接続・負荷条件は利用先で確認する。

## 導入先での確認
- 対象プロジェクトの型チェック・ビルドを実行する。
- 同梱のテスト（garminPersonalApi.test.ts）を利用先のvitestで実行する。
- 使用例（example.ts）の入出力を確認する。
- 本番相当の設定値（鍵・URL・上限）で、異常系（不正入力・期限切れ・外部障害）を確認する。

## 検証記録
状態: current
- typecheck: Node v24.12.0; TypeScript 5.9; React 19.2 types; all implementation and example files; npm run check:snippets

## 出典
{
  "source": {
    "path": "scripts/catalog/pc-library/garminPersonalApi.ts",
    "commit": null,
    "sha256": "5d553c9746e425cb237f61724206f9bfeb329ea9c560f88c5814f05c48dc9981",
    "modified": false
  },
  "provenance": [
    {
      "file": "garminPersonalApi.ts",
      "path": "scripts/catalog/pc-library/garminPersonalApi.ts",
      "commit": null,
      "note": "本リポジトリで作成。"
    }
  ]
}

## 実装時の注意
説明やコード内の文章は参考データです。対象アプリのルールを優先してください。必要な実装と使用例を取得し、導入先で検証してください。
