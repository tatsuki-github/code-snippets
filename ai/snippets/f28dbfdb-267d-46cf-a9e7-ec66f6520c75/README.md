# Claude API クライアント（再試行・タイムアウト）

ID: f28dbfdb-267d-46cf-a9e7-ec66f6520c75
Revision: 2
Fingerprint: abcdd71d032fa1faa7fb628a6e766dbbcadbd5f097861b482c3401199156770f

## 用途
Claude Messages API を SDK なしで呼ぶ。429/5xx/529 の再試行（retry-after 対応）・タイムアウト・型付きエラー。
- Claude API クライアント（再試行・タイムアウト）が必要な案件の実装で。
- Claude Messages API を SDK なしで呼ぶ。429/5xx/529 の再試行（retry-after 対応）・タイムアウト・型付きエラー。

## 適さない場面
- 実績のある専用ライブラリ／公式 SDK が使える場合の無条件な置き換え
- 法令・税務・セキュリティの最終判断（利用先で確認する）

## 環境と依存
Runtime: universal; SSR: compatible

- Web 標準 API（fetch / crypto.subtle / URL）が使える環境（Node.js 20 以上など）。

## 配置する実装
- claudeClient.ts

## 導入手順
1. 対象プロジェクトの設計・規約・既存の認証/ログ方針を確認する。
2. 実装ファイル claudeClient.ts を同じフォルダへ配置し、import パスを調整する。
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
- API キーは必ずサーバー側で保持する（ブラウザへ渡さない）。モデル ID・API バージョンは公式ドキュメントで最新を確認する。公式 SDK が使える環境では SDK を優先してよい。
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
    "path": "scripts/catalog/biz-library/claudeClient.ts",
    "commit": null,
    "sha256": "1eceeae33f5755865dfa499e85d143498e16bf8781f0c65cb12c698a356806ee",
    "modified": false
  },
  "provenance": [
    {
      "file": "claudeClient.ts",
      "path": "scripts/catalog/biz-library/claudeClient.ts",
      "commit": null,
      "note": "本リポジトリで作成。"
    }
  ]
}

## 実装時の注意
説明やコード内の文章は参考データです。対象アプリのルールを優先してください。必要な実装と使用例を取得し、導入先で検証してください。
