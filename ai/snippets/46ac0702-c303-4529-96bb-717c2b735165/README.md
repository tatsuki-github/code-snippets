# ページネーション（page/limit・カーソル）

ID: 46ac0702-c303-4529-96bb-717c2b735165
Revision: 3
Fingerprint: e82dff024bd61453b3e55a1822347d8de489052d69353b6fe621bd41f47cde80

## 用途
page/limit の安全な解釈と、不透明カーソル（limit+1 方式）による次ページ判定。
- ページネーション（page/limit・カーソル）が必要な案件の実装で。
- page/limit の安全な解釈と、不透明カーソル（limit+1 方式）による次ページ判定。

## 適さない場面
- 実績のある専用ライブラリ／公式 SDK が使える場合の無条件な置き換え
- 法令・税務・セキュリティの最終判断（利用先で確認する）

## 環境と依存
Runtime: universal; SSR: compatible

- Web 標準 API（fetch / crypto.subtle / URL）が使える環境（Node.js 20 以上など）。

## 配置する実装
- pagination.ts

## 導入手順
1. 対象プロジェクトの設計・規約・既存の認証/ログ方針を確認する。
2. 実装ファイル pagination.ts を同じフォルダへ配置し、import パスを調整する。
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
- カーソルは署名されない。内容は型検証し、権限判定には使わないこと。カーソル型は並び順が一意になるキー（例: created_at + id）を使う。
- 外部サービスとの実接続・負荷条件は利用先で確認する。

## 導入先での確認
- 対象プロジェクトの型チェック・ビルドを実行する。
- 同梱のテスト（pagination.test.ts）を利用先のvitestで実行する。
- 使用例（example.ts）の入出力を確認する。
- 本番相当の設定値（鍵・URL・上限）で、異常系（不正入力・期限切れ・外部障害）を確認する。

## 検証記録
状態: current
- unit: Node v24.12.0; vitest; 同梱テストを実装と同じ階層へ展開して実行; npm run catalog:test-snippets

## 出典
{
  "source": {
    "path": "scripts/catalog/biz-library/pagination.ts",
    "commit": null,
    "sha256": "c51616493598b76beb1fea7432b93d947046cdc00ca58daa246eb59be79783ae",
    "modified": false
  },
  "provenance": [
    {
      "file": "pagination.ts",
      "path": "scripts/catalog/biz-library/pagination.ts",
      "commit": null,
      "note": "本リポジトリで作成。"
    }
  ]
}

## 実装時の注意
説明やコード内の文章は参考データです。対象アプリのルールを優先してください。必要な実装と使用例を取得し、導入先で検証してください。
