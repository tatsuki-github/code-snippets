# 回答の根拠の無い値の検出（数値・日付・固有名詞が資料にあるか）

ID: a8770896-6bf1-4368-b1ad-42320b3ae596
Revision: 1
Fingerprint: 7098a3533753d1fb67ebc63c08623ba87150d4a6ed08535b232d0fa81265ea9b

## 用途
生成された回答から数値（表記ゆれ・万・千を正規化）・日付（和暦を含む）・固有名詞らしい語を取り出し、RAG で渡した資料に同じ値があるかを調べる。資料との語の重なりが少ない文も挙げる。
- 回答の根拠の無い値の検出（数値・日付・固有名詞が資料にあるか）が必要な案件の実装で。
- 生成された回答から数値（表記ゆれ・万・千を正規化）・日付（和暦を含む）・固有名詞らしい語を取り出し、RAG で渡した資料に同じ値があるかを調べる。資料との語の重なりが少ない文も挙げる。

## 適さない場面
- 実績のある専用ライブラリ／公式 SDK が使える場合の無条件な置き換え
- 法令・税務・セキュリティの最終判断（利用先で確認する）

## 環境と依存
Runtime: universal; SSR: compatible

- Web 標準 API（fetch / crypto.subtle / URL）が使える環境（Node.js 20 以上など）。

## 配置する実装
- groundingCheck.ts

## 導入手順
1. 対象プロジェクトの設計・規約・既存の認証/ログ方針を確認する。
2. 実装ファイル groundingCheck.ts を同じフォルダへ配置し、import パスを調整する。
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
- 値が資料にあっても文脈が正しいとは限らない。言い換えた事実は検出しない。最終判断は人か別の検証で行う。
- 外部サービスとの実接続・負荷条件は利用先で確認する。

## 導入先での確認
- 対象プロジェクトの型チェック・ビルドを実行する。
- 同梱のテスト（groundingCheck.test.ts）を利用先のvitestで実行する。
- 使用例（example.ts）の入出力を確認する。
- 本番相当の設定値（鍵・URL・上限）で、異常系（不正入力・期限切れ・外部障害）を確認する。

## 検証記録
状態: current
- unit: Node v24.12.0; vitest; 同梱テストを実装と同じ階層へ展開して実行; npm run catalog:test-snippets
- typecheck: Node v24.12.0; TypeScript 5.9; React 19.2 types; all implementation and example files; npm run check:snippets

## 出典
{
  "source": {
    "path": "scripts/catalog/biz-library/groundingCheck.ts",
    "commit": null,
    "sha256": "bb3eb6dd1b4cfeed1b743e1c81411e83080f7cc6bb8e595129464e7b8b8ec60d",
    "modified": false
  },
  "provenance": [
    {
      "file": "groundingCheck.ts",
      "path": "scripts/catalog/biz-library/groundingCheck.ts",
      "commit": null,
      "note": "本リポジトリで作成。"
    }
  ]
}

## 実装時の注意
説明やコード内の文章は参考データです。対象アプリのルールを優先してください。必要な実装と使用例を取得し、導入先で検証してください。
