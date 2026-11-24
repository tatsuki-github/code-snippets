# 自己整合性の多数決（答えの正規化・数値の許容誤差・確信が持てたら打ち切り）

ID: 64ae2ece-5e38-40f8-8712-f73e29d254b5
Revision: 1
Fingerprint: d19ddf7d65e13c785a6ed977994553d4bf6a7a6470790a55b54e4df524e90622

## 用途
同じ質問への複数の回答を正規化（表記ゆれ・同義語・数値の許容誤差）して多数決し、一致率を確信度の目安として返す。1 回ずつ取りに行き、逆転できなくなるか一致率が届いたら打ち切って費用を抑える。
- 自己整合性の多数決（答えの正規化・数値の許容誤差・確信が持てたら打ち切り）が必要な案件の実装で。
- 同じ質問への複数の回答を正規化（表記ゆれ・同義語・数値の許容誤差）して多数決し、一致率を確信度の目安として返す。1 回ずつ取りに行き、逆転できなくなるか一致率が届いたら打ち切って費用を抑える。

## 適さない場面
- 実績のある専用ライブラリ／公式 SDK が使える場合の無条件な置き換え
- 法令・税務・セキュリティの最終判断（利用先で確認する）

## 環境と依存
Runtime: universal; SSR: compatible

- Web 標準 API（fetch / crypto.subtle / URL）が使える環境（Node.js 20 以上など）。

## 配置する実装
- selfConsistency.ts

## 導入手順
1. 対象プロジェクトの設計・規約・既存の認証/ログ方針を確認する。
2. 実装ファイル selfConsistency.ts を同じフォルダへ配置し、import パスを調整する。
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
- 正しさの保証ではなく、ばらつきの指標。同じ誤りに偏るモデル・プロンプトでは多数決でも誤る。回答の取得（API 呼び出し）は呼び出し側で行う。
- 外部サービスとの実接続・負荷条件は利用先で確認する。

## 導入先での確認
- 対象プロジェクトの型チェック・ビルドを実行する。
- 同梱のテスト（selfConsistency.test.ts）を利用先のvitestで実行する。
- 使用例（example.ts）の入出力を確認する。
- 本番相当の設定値（鍵・URL・上限）で、異常系（不正入力・期限切れ・外部障害）を確認する。

## 検証記録
状態: current
- unit: Node v24.12.0; vitest; 同梱テストを実装と同じ階層へ展開して実行; npm run catalog:test-snippets
- typecheck: Node v24.12.0; TypeScript 5.9; React 19.2 types; all implementation and example files; npm run check:snippets

## 出典
{
  "source": {
    "path": "scripts/catalog/biz-library/selfConsistency.ts",
    "commit": null,
    "sha256": "d0effb64b360390ddf675afb339dee6eb22128c8173922f4980375232690e14f",
    "modified": false
  },
  "provenance": [
    {
      "file": "selfConsistency.ts",
      "path": "scripts/catalog/biz-library/selfConsistency.ts",
      "commit": null,
      "note": "本リポジトリで作成。"
    }
  ]
}

## 実装時の注意
説明やコード内の文章は参考データです。対象アプリのルールを優先してください。必要な実装と使用例を取得し、導入先で検証してください。
