# 絞り込み検索（複数選択・範囲・ファセット件数）の安全な条件組み立て

ID: e16dc11f-31a0-4f70-a59a-508e3bacd0f5
Revision: 3
Fingerprint: 0963c62a240b5fb05ac36f9c3ed4e4f0082f538875e678ebc1a19d82ccb4fa31

## 用途
URL のクエリを項目定義で検証し、列名の許可リストとプレースホルダーだけで WHERE 句を作る。複数選択(IN)・範囲・真偽・キーワード、他の条件を保ったままの項目別件数（ファセット）と範囲の最小・最大。
- 絞り込み検索（複数選択・範囲・ファセット件数）の安全な条件組み立てが必要な案件の実装で。
- URL のクエリを項目定義で検証し、列名の許可リストとプレースホルダーだけで WHERE 句を作る。複数選択(IN)・範囲・真偽・キーワード、他の条件を保ったままの項目別件数（ファセット）と範囲の最小・最大。

## 適さない場面
- 実績のある専用ライブラリ／公式 SDK が使える場合の無条件な置き換え
- 法令・税務・セキュリティの最終判断（利用先で確認する）

## 環境と依存
Runtime: universal; SSR: compatible

- Web 標準 API（fetch / crypto.subtle / URL）が使える環境（Node.js 20 以上など）。

## 配置する実装
- facetSearch.ts
- listQuery.ts

## 導入手順
1. 対象プロジェクトの設計・規約・既存の認証/ログ方針を確認する。
2. 実装ファイル facetSearch.ts、listQuery.ts を同じフォルダへ配置し、import パスを調整する。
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
- 識別子（列名・テーブル名）は項目定義と呼び出し側の固定値だけを使い、値は常にプレースホルダー。キーワードは LIKE の部分一致で、数万件を超える全文検索には FTS（SQLite の FTS5 trigram など）や検索エンジンを使う。件数の集計は項目ごとに 1 回の SQL を流すため、項目数と対象件数に応じて索引を用意する。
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
    "path": "scripts/catalog/biz-library/facetSearch.ts",
    "commit": null,
    "sha256": "8fd54d1613028f077ef8e4f0fc61d1715b5babf1bc401d39e84ea1707d71011a",
    "modified": false
  },
  "provenance": [
    {
      "file": "facetSearch.ts",
      "path": "scripts/catalog/biz-library/facetSearch.ts",
      "commit": null,
      "note": "本リポジトリで作成。"
    },
    {
      "file": "listQuery.ts",
      "path": "scripts/catalog/biz-library/listQuery.ts",
      "commit": null,
      "note": "本リポジトリで作成。"
    }
  ]
}

## 実装時の注意
説明やコード内の文章は参考データです。対象アプリのルールを優先してください。必要な実装と使用例を取得し、導入先で検証してください。
