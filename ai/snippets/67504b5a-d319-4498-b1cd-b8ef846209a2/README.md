# 日本語の全文検索（文字 2-gram + BM25）

ID: 67504b5a-d319-4498-b1cd-b8ef846209a2
Revision: 3
Fingerprint: 2b3d23bf3f43250bb2679fe19693b826edfb74c76addbf827753e2af803038fc

## 用途
形態素解析器や埋め込み API なしで、社内マニュアル・FAQ を日本語で検索する。語の途中の一致や言い換え（返金の手順 → 返金手続き）も拾い、RAG の資料取得に使える。
- 日本語の全文検索（文字 2-gram + BM25）が必要な案件の実装で。
- 形態素解析器や埋め込み API なしで、社内マニュアル・FAQ を日本語で検索する。語の途中の一致や言い換え（返金の手順 → 返金手続き）も拾い、RAG の資料取得に使える。

## 適さない場面
- 実績のある専用ライブラリ／公式 SDK が使える場合の無条件な置き換え
- 法令・税務・セキュリティの最終判断（利用先で確認する）

## 環境と依存
Runtime: universal; SSR: compatible

- Web 標準 API（fetch / crypto.subtle / URL）が使える環境（Node.js 20 以上など）。

## 配置する実装
- textSearch.ts
- chunkText.ts

## 導入手順
1. 対象プロジェクトの設計・規約・既存の認証/ログ方針を確認する。
2. 実装ファイル textSearch.ts、chunkText.ts を同じフォルダへ配置し、import パスを調整する。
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
- メモリ上の索引（再起動で作り直す。数万件程度まで）。意味の近さ（同義語・言い換え）までは捉えないので、精度が足りない場合は埋め込みによるベクトル検索（vectorSearch）と併用する。語彙のずれが大きい質問は取りこぼす。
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
    "path": "scripts/catalog/biz-library/textSearch.ts",
    "commit": null,
    "sha256": "d9a34856ca8642456298b0b9f90e2f6b31338d3ec9b80025714e1f3a63077fee",
    "modified": false
  },
  "provenance": [
    {
      "file": "textSearch.ts",
      "path": "scripts/catalog/biz-library/textSearch.ts",
      "commit": null,
      "note": "本リポジトリで作成。"
    },
    {
      "file": "chunkText.ts",
      "path": "scripts/catalog/biz-library/chunkText.ts",
      "commit": null,
      "note": "本リポジトリで作成。"
    }
  ]
}

## 実装時の注意
説明やコード内の文章は参考データです。対象アプリのルールを優先してください。必要な実装と使用例を取得し、導入先で検証してください。
