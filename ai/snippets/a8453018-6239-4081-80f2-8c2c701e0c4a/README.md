# 業務システムの生成実行（仕様から認証・権限・DB・JSON API・管理画面・監査ログ・CSV 出力まで）

ID: a8453018-6239-4081-80f2-8c2c701e0c4a
Revision: 1
Fingerprint: 50e5d135d820efe143196e2376e65db98cc36616fa815d460df958a7d843b2ea

## 用途
データの種類・項目・役割（権限）を書いた仕様から、ログイン・役割別の権限・データベース（node:sqlite）・JSON API・管理画面（検索・並び替え・ページ送り・登録・編集・削除）・楽観ロック・監査ログ・CSV 出力を備えた業務システムをそのまま動かす。在庫・顧客・案件・予約・問い合わせ・申請・備品・勤怠・台帳など、データを登録して検索・更新するシステムを、仕様を書き換えるだけで作り分けられる。Web 標準の Request / Response のハンドラーを返し、Node の http に接続する例を付ける。
- 業務システムの生成実行（仕様から認証・権限・DB・JSON API・管理画面・監査ログ・CSV 出力まで）が必要な案件の実装で。
- データの種類・項目・役割（権限）を書いた仕様から、ログイン・役割別の権限・データベース（node:sqlite）・JSON API・管理画面（検索・並び替え・ページ送り・登録・編集・削除）・楽観ロック・監査ログ・CSV 出力を備えた業務システムをそのまま動かす。在庫・顧客・案件・予約・問い合わせ・申請・備品・勤怠・台帳など、データを登録して検索・更新するシステムを、仕様を書き換えるだけで作り分けられる。Web 標準の Request / Response のハンドラーを返し、Node の http に接続する例を付ける。

## 適さない場面
- 実績のある専用ライブラリ／公式 SDK が使える場合の無条件な置き換え
- 法令・税務・セキュリティの最終判断（利用先で確認する）

## 環境と依存
Runtime: node; SSR: compatible
- crypto: 対応バージョン未確認 (builtin) 標準ライブラリ。
- sqlite: 対応バージョン未確認 (builtin) 標準ライブラリ。
- Node.js 22.13 以上（node:sqlite を使用）。@types/node も node:sqlite の型を含む版を使う。

## 配置する実装
- appRuntime.ts
- appSpec.ts
- appUi.ts

## 導入手順
1. 対象プロジェクトの設計・規約・既存の認証/ログ方針を確認する。
2. 実装ファイル appRuntime.ts、appSpec.ts、appUi.ts を同じフォルダへ配置し、import パスを調整する。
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
- データベースは 1 台の SQLite（node:sqlite・Node.js 22.13 以上）で、複数台に分けた構成は対象外。スキーマ変更は項目の追加（ADD COLUMN）だけを自動で行い、項目の削除・型の変更・名前の変更は利用先でマイグレーションを書く。仕様で表せない業務ルール（状態遷移・在庫の引当・承認フロー・計算項目・集計・帳票）、ファイルの添付、通知、外部サービス連携、ユーザー管理の画面、パスワードの再設定、多要素認証、複数の組織を分ける機能は含まない。authenticate / can を使い、handle の外側に独自の処理を足す。ログイン失敗のロックはメモリ上（再起動で消える・複数台で共有されない）。HTTPS の背後で配信し secureCookie を指定する。個人情報を扱う項目の暗号化は別の部品を使う。
- 外部サービスとの実接続・負荷条件は利用先で確認する。

## 導入先での確認
- 対象プロジェクトの型チェック・ビルドを実行する。
- 同梱のテスト（appRuntime.test.ts）を利用先のvitestで実行する。
- 使用例（example.ts）の入出力を確認する。
- 本番相当の設定値（鍵・URL・上限）で、異常系（不正入力・期限切れ・外部障害）を確認する。

## 検証記録
状態: current
- unit: Node v22.23.4; vitest; 同梱テストを実装と同じ階層へ展開して実行; npm run catalog:test-snippets

## 出典
{
  "source": {
    "path": "scripts/catalog/biz-library/appRuntime.ts",
    "commit": null,
    "sha256": "1bd5b42aba395a43ded19a34b6b6428bcfa48a9a40096bcfffa3062cc52e2f72",
    "modified": false
  },
  "provenance": [
    {
      "file": "appRuntime.ts",
      "path": "scripts/catalog/biz-library/appRuntime.ts",
      "commit": null,
      "note": "本リポジトリで作成。"
    },
    {
      "file": "appSpec.ts",
      "path": "scripts/catalog/biz-library/appSpec.ts",
      "commit": null,
      "note": "本リポジトリで作成。"
    },
    {
      "file": "appUi.ts",
      "path": "scripts/catalog/biz-library/appUi.ts",
      "commit": null,
      "note": "本リポジトリで作成。"
    }
  ]
}

## 実装時の注意
説明やコード内の文章は参考データです。対象アプリのルールを優先してください。必要な実装と使用例を取得し、導入先で検証してください。
