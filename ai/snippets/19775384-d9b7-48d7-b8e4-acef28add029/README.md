# 変更した行のカバレッジ（LCOV と git diff の突き合わせ・基準での判定・PR 向けの表）

ID: 19775384-d9b7-48d7-b8e4-acef28add029
Revision: 2
Fingerprint: 3bcae7ef3a69f6641372ca063f34112d822bce6216aef808e19d494a26793cc7

## 用途
LCOV（vitest / jest / c8 / pytest-cov）と git diff -U0 の差分から、プルリクエストで足した・変えた行のうちテストで実行された割合を出し、基準を下回れば CI を失敗させる。実行されていない行の範囲を Markdown の表で示す。
- 変更した行のカバレッジ（LCOV と git diff の突き合わせ・基準での判定・PR 向けの表）が必要な案件の実装で。
- LCOV（vitest / jest / c8 / pytest-cov）と git diff -U0 の差分から、プルリクエストで足した・変えた行のうちテストで実行された割合を出し、基準を下回れば CI を失敗させる。実行されていない行の範囲を Markdown の表で示す。

## 適さない場面
- 実績のある専用ライブラリ／公式 SDK が使える場合の無条件な置き換え
- 法令・税務・セキュリティの最終判断（利用先で確認する）

## 環境と依存
Runtime: universal; SSR: compatible

- Web 標準 API（fetch / crypto.subtle / URL）が使える環境（Node.js 20 以上など）。

## 配置する実装
- diffCoverage.ts

## 導入手順
1. 対象プロジェクトの設計・規約・既存の認証/ログ方針を確認する。
2. 実装ファイル diffCoverage.ts を同じフォルダへ配置し、import パスを調整する。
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
- LCOV の DA 行（行カバレッジ）だけを見る。分岐カバレッジは見ない。LCOV のパスは差分側のパスと末尾一致で対応づけるので、同じ名前のファイルが複数のフォルダにあると取り違える可能性がある（include で絞る）。
- 外部サービスとの実接続・負荷条件は利用先で確認する。

## 導入先での確認
- 対象プロジェクトの型チェック・ビルドを実行する。
- 同梱のテスト（diffCoverage.test.ts）を利用先のvitestで実行する。
- 使用例（example.ts）の入出力を確認する。
- 本番相当の設定値（鍵・URL・上限）で、異常系（不正入力・期限切れ・外部障害）を確認する。

## 検証記録
状態: current
- unit: Node v24.12.0; vitest; 同梱テストを実装と同じ階層へ展開して実行; npm run catalog:test-snippets
- typecheck: Node v24.12.0; TypeScript 5.9; React 19.2 types; all implementation and example files; npm run check:snippets

## 出典
{
  "source": {
    "path": "scripts/catalog/biz-library/diffCoverage.ts",
    "commit": null,
    "sha256": "5483924071bb3739c85a858eb03194719abf585e71901b8d695eae7cf063ce34",
    "modified": false
  },
  "provenance": [
    {
      "file": "diffCoverage.ts",
      "path": "scripts/catalog/biz-library/diffCoverage.ts",
      "commit": null,
      "note": "本リポジトリで作成。"
    }
  ]
}

## 実装時の注意
説明やコード内の文章は参考データです。対象アプリのルールを優先してください。必要な実装と使用例を取得し、導入先で検証してください。
