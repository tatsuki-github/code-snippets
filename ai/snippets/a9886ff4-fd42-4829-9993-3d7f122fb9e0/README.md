# Webhook 署名検証（Stripe・Slack・LINE・汎用 HMAC）

ID: a9886ff4-fd42-4829-9993-3d7f122fb9e0
Revision: 1
Fingerprint: df9d96eb7381a2ae1502b5993bd5e2c2e75323737b58191452794a4570352779

## 用途
Stripe / Slack / LINE / 汎用 HMAC の Webhook 署名を定数時間で検証する（再送攻撃対策のタイムスタンプ確認付き）。
- Webhook 署名検証（Stripe・Slack・LINE・汎用 HMAC）が必要な案件の実装で。
- Stripe / Slack / LINE / 汎用 HMAC の Webhook 署名を定数時間で検証する（再送攻撃対策のタイムスタンプ確認付き）。

## 適さない場面
- 実績のある専用ライブラリ／公式 SDK が使える場合の無条件な置き換え
- 法令・税務・セキュリティの最終判断（利用先で確認する）

## 環境と依存
Runtime: universal; SSR: compatible

- Web 標準 API（fetch / crypto.subtle / URL）が使える環境（Node.js 20 以上など）。

## 配置する実装
- webhookSignature.ts

## 導入手順
1. 対象プロジェクトの設計・規約・既存の認証/ログ方針を確認する。
2. 実装ファイル webhookSignature.ts を同じフォルダへ配置し、import パスを調整する。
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
- 必ずパース前の生ボディ文字列で検証すること（JSON.parse 後の再 stringify は不可）。イベント ID での重複排除も併用する。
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
    "path": "scripts/catalog/biz-library/webhookSignature.ts",
    "commit": null,
    "sha256": "2ec2de3056fe192b8996764d022bf507cafc96d950af65e3734cb369af2215c8",
    "modified": false
  },
  "provenance": [
    {
      "file": "webhookSignature.ts",
      "path": "scripts/catalog/biz-library/webhookSignature.ts",
      "commit": null,
      "note": "本リポジトリで作成。"
    }
  ]
}

## 実装時の注意
説明やコード内の文章は参考データです。対象アプリのルールを優先してください。必要な実装と使用例を取得し、導入先で検証してください。
