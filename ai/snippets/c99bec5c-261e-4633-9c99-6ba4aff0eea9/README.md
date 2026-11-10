# Amazon SES の恒久バウンス・苦情と配信抑止の判定

ID: c99bec5c-261e-4633-9c99-6ba4aff0eea9
Revision: 2
Fingerprint: 52aaf0efdc97e17eb57de8eeb96f0fd7a10773bdb9ec0412bf89c45b26db051f

## 用途
認証済み SES 通知を分類し、恒久バウンスと宛先を特定できる苦情を抑止候補にする。宛先が曖昧な通知は要確認にする。
- Amazon SES の恒久バウンス・苦情と配信抑止の判定が必要な案件の実装で。
- 認証済み SES 通知を分類し、恒久バウンスと宛先を特定できる苦情を抑止候補にする。宛先が曖昧な通知は要確認にする。

## 適さない場面
- 実績のある専用ライブラリ／公式 SDK が使える場合の無条件な置き換え
- 法令・税務・セキュリティの最終判断（利用先で確認する）

## 環境と依存
Runtime: universal; SSR: compatible

- Web 標準 API（fetch / crypto.subtle / URL）が使える環境（Node.js 20 以上など）。

## 配置する実装
- sesEmailFeedback.ts

## 導入手順
1. 対象プロジェクトの設計・規約・既存の認証/ログ方針を確認する。
2. 実装ファイル sesEmailFeedback.ts を同じフォルダへ配置し、import パスを調整する。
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
- 受信経路を検証した後の SES JSON が対象。実際の抑止書き込み、SNS 外側の署名確認、フィードバック ID の重複排除は利用先で行う。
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
    "path": "scripts/catalog/biz-library/sesEmailFeedback.ts",
    "commit": null,
    "sha256": "e9fdf726644b10e1f9930524df6a568ccb1eb162a8fdb3cecf95d286f507a582",
    "modified": false
  },
  "provenance": [
    {
      "file": "sesEmailFeedback.ts",
      "path": "scripts/catalog/biz-library/sesEmailFeedback.ts",
      "commit": null,
      "note": "本リポジトリで作成。"
    }
  ]
}

## 実装時の注意
説明やコード内の文章は参考データです。対象アプリのルールを優先してください。必要な実装と使用例を取得し、導入先で検証してください。
