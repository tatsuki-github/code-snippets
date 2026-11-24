# ログイン試行の制限（待ち時間の倍増・ロック・IP 単位）

ID: f8ec8e89-27df-4a6a-9e85-c1ba53bcd14b
Revision: 1
Fingerprint: 9bc164f8f6436a7abc65bd5e2e59d8aab2eb9a269e3551baa1e0e5a6eeeec28a

## 用途
アカウント単位では失敗が続くほど待ち時間を倍にし（任意でロック）、IP 単位ではパスワードスプレーを止める。成功で消すのはアカウント単位だけ。保存先は差し替え可能。
- ログイン試行の制限（待ち時間の倍増・ロック・IP 単位）が必要な案件の実装で。
- アカウント単位では失敗が続くほど待ち時間を倍にし（任意でロック）、IP 単位ではパスワードスプレーを止める。成功で消すのはアカウント単位だけ。保存先は差し替え可能。

## 適さない場面
- 実績のある専用ライブラリ／公式 SDK が使える場合の無条件な置き換え
- 法令・税務・セキュリティの最終判断（利用先で確認する）

## 環境と依存
Runtime: universal; SSR: compatible

- Web 標準 API（fetch / crypto.subtle / URL）が使える環境（Node.js 20 以上など）。

## 配置する実装
- loginThrottle.ts

## 導入手順
1. 対象プロジェクトの設計・規約・既存の認証/ログ方針を確認する。
2. 実装ファイル loginThrottle.ts を同じフォルダへ配置し、import パスを調整する。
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
- 既定はメモリ保存。複数台では Redis / DB の保存先を実装する。IP はプロキシの後ろでは信頼できる X-Forwarded-For から取る。応答はアカウントの有無が分からない文言にする。
- 外部サービスとの実接続・負荷条件は利用先で確認する。

## 導入先での確認
- 対象プロジェクトの型チェック・ビルドを実行する。
- 同梱のテスト（loginThrottle.test.ts）を利用先のvitestで実行する。
- 使用例（example.ts）の入出力を確認する。
- 本番相当の設定値（鍵・URL・上限）で、異常系（不正入力・期限切れ・外部障害）を確認する。

## 検証記録
状態: current
- unit: Node v24.12.0; vitest; 同梱テストを実装と同じ階層へ展開して実行; npm run catalog:test-snippets
- typecheck: Node v24.12.0; TypeScript 5.9; React 19.2 types; all implementation and example files; npm run check:snippets

## 出典
{
  "source": {
    "path": "scripts/catalog/biz-library/loginThrottle.ts",
    "commit": null,
    "sha256": "3c82fe00757aac13a482fe3033f6723f7386efe85212e2170c5f3776380fc674",
    "modified": false
  },
  "provenance": [
    {
      "file": "loginThrottle.ts",
      "path": "scripts/catalog/biz-library/loginThrottle.ts",
      "commit": null,
      "note": "本リポジトリで作成。"
    }
  ]
}

## 実装時の注意
説明やコード内の文章は参考データです。対象アプリのルールを優先してください。必要な実装と使用例を取得し、導入先で検証してください。
