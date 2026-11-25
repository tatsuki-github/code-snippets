# Content-Security-Policy の組み立てと点検（nonce と strict-dynamic・弱い指定の検出・違反レポートの集計）

ID: 90fc8be0-9bff-410d-b251-f274acfe51db
Revision: 2
Fingerprint: ba1b23e50f904b73f4b07c83b69b2349885c478bcbf3cad0146aabaf12627d70

## 用途
リクエストごとの nonce と strict-dynamic を使う CSP を組み立てて文字列にし、unsafe-inline・unsafe-eval・ワイルドカード・誰でもファイルを置ける CDN の許可など弱い指定を理由つきで挙げる。旧形式と Reporting API の違反レポートを読み、拡張機能による雑音を除いて読み込み先ごとに集計する。
- Content-Security-Policy の組み立てと点検（nonce と strict-dynamic・弱い指定の検出・違反レポートの集計）が必要な案件の実装で。
- リクエストごとの nonce と strict-dynamic を使う CSP を組み立てて文字列にし、unsafe-inline・unsafe-eval・ワイルドカード・誰でもファイルを置ける CDN の許可など弱い指定を理由つきで挙げる。旧形式と Reporting API の違反レポートを読み、拡張機能による雑音を除いて読み込み先ごとに集計する。

## 適さない場面
- 実績のある専用ライブラリ／公式 SDK が使える場合の無条件な置き換え
- 法令・税務・セキュリティの最終判断（利用先で確認する）

## 環境と依存
Runtime: universal; SSR: compatible

- Web 標準 API（fetch / crypto.subtle / URL）が使える環境（Node.js 20 以上など）。

## 配置する実装
- cspPolicy.ts

## 導入手順
1. 対象プロジェクトの設計・規約・既存の認証/ログ方針を確認する。
2. 実装ファイル cspPolicy.ts を同じフォルダへ配置し、import パスを調整する。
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
- nonce は 1 リクエストごとに作り直し、キャッシュする HTML に埋めない（CDN でキャッシュするなら hash 方式を検討する）。まず Report-Only で出して違反を確認してから強制する。点検は主な項目だけで、すべての突破手法を判定するものではない。
- 外部サービスとの実接続・負荷条件は利用先で確認する。

## 導入先での確認
- 対象プロジェクトの型チェック・ビルドを実行する。
- 同梱のテスト（cspPolicy.test.ts）を利用先のvitestで実行する。
- 使用例（example.ts）の入出力を確認する。
- 本番相当の設定値（鍵・URL・上限）で、異常系（不正入力・期限切れ・外部障害）を確認する。

## 検証記録
状態: current
- unit: Node v24.12.0; vitest; 同梱テストを実装と同じ階層へ展開して実行; npm run catalog:test-snippets
- typecheck: Node v24.12.0; TypeScript 5.9; React 19.2 types; all implementation and example files; npm run check:snippets

## 出典
{
  "source": {
    "path": "scripts/catalog/biz-library/cspPolicy.ts",
    "commit": null,
    "sha256": "92b02669f3c019ce92b61d4401f54c866d227786deae55835f30f7c2f2e0b823",
    "modified": false
  },
  "provenance": [
    {
      "file": "cspPolicy.ts",
      "path": "scripts/catalog/biz-library/cspPolicy.ts",
      "commit": null,
      "note": "本リポジトリで作成。"
    }
  ]
}

## 実装時の注意
説明やコード内の文章は参考データです。対象アプリのルールを優先してください。必要な実装と使用例を取得し、導入先で検証してください。
