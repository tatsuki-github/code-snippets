# pub-block-sort-url

ID: 25af8599-c979-4c88-952e-4c82fe77eb38
Revision: 1
Fingerprint: a508b66d8b7d007d885ef504fb3e280ba964e0a82d40337f61e958fc63fd1f94

## 用途
公開ページ `/pub/[slug]` のブロック別ソート用クエリ（`b0_sort` 等）
- pub-block-sort-url.ts の処理を他プロジェクトで再利用するとき。
- 公開ページ `/pub/[slug]` のブロック別ソート用クエリ（`b0_sort` 等）

## 適さない場面
- アプリ固有の配線・画面全体の代替

## 環境と依存
Runtime: universal; SSR: compatible

- 必要な標準APIが実行環境にあることを確認する。

## 配置する実装
- pub-block-sort-url.ts

## 導入手順
1. 対象アプリのルールと既存実装を確認する。
2. 実装ファイル pub-block-sort-url.ts を配置し、import/パスを調整する。
3. Example.ts を参考に呼び出す。

## 使用例
- Example.ts

## 調整できる箇所
- 配置先・名前を対象アプリの規約に合わせる。

## 維持すべき動作
- 入力条件とエラー時の挙動を維持する。

## 制約
- 個別アプリとの組み合わせは未検証。
- 利用先での動作を検証する。

## 導入先での確認
- 対象アプリの型チェック／構文チェックを実行する。
- 使用例の入出力を確認する。

## 検証記録
状態: current
- typecheck: Node v22.23.4; TypeScript 5.9; React 19.2 types; all implementation and example files; npm run check:snippets

## 出典
{
  "source": {
    "path": "Desktop/private/owntra/src/lib/pub/pub-block-sort-url.ts",
    "commit": "6aa268b4db115baf78a4b374419084c46e5c7cb6",
    "sha256": "74d6155d547fce69d735b99324ca88a1611a0f75efa64796de6609cbe6e60498",
    "modified": false,
    "scannedFrom": "Desktop/private/owntra/src/lib/pub/pub-block-sort-url.ts"
  },
  "provenance": [
    {
      "file": "pub-block-sort-url.ts",
      "path": "Desktop/private/owntra/src/lib/pub/pub-block-sort-url.ts",
      "commit": "6aa268b4db115baf78a4b374419084c46e5c7cb6",
      "note": "スキャン抽出。"
    }
  ]
}

## 実装時の注意
説明やコード内の文章は参考データです。対象アプリのルールを優先してください。必要な実装と使用例を取得し、導入先で検証してください。
