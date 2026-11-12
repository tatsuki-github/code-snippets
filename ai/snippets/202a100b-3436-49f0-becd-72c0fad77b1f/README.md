# is-public-page-table-missing-error

ID: 202a100b-3436-49f0-becd-72c0fad77b1f
Revision: 1
Fingerprint: a1e87e262dc846488f7a9aa67586ef60e13c1c8045f02e56c02b3fdd350709a6

## 用途
Supabase PostgREST が `PublicPage` をスキーマに持たないとき（未マイグレーション等）のエラーか
- is-public-page-table-missing-error.ts の処理を他プロジェクトで再利用するとき。
- Supabase PostgREST が `PublicPage` をスキーマに持たないとき（未マイグレーション等）のエラーか

## 適さない場面
- アプリ固有の配線・画面全体の代替

## 環境と依存
Runtime: universal; SSR: compatible

- 必要な標準APIが実行環境にあることを確認する。

## 配置する実装
- is-public-page-table-missing-error.ts

## 導入手順
1. 対象アプリのルールと既存実装を確認する。
2. 実装ファイル is-public-page-table-missing-error.ts を配置し、import/パスを調整する。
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
    "path": "Desktop/private/owntra/src/lib/is-public-page-table-missing-error.ts",
    "commit": "6aa268b4db115baf78a4b374419084c46e5c7cb6",
    "sha256": "94d78777e2866ca88c332198bd949590d237f047c9b593dc8400366681b9faf5",
    "modified": false,
    "scannedFrom": "Desktop/private/owntra/src/lib/is-public-page-table-missing-error.ts"
  },
  "provenance": [
    {
      "file": "is-public-page-table-missing-error.ts",
      "path": "Desktop/private/owntra/src/lib/is-public-page-table-missing-error.ts",
      "commit": "6aa268b4db115baf78a4b374419084c46e5c7cb6",
      "note": "スキャン抽出。"
    }
  ]
}

## 実装時の注意
説明やコード内の文章は参考データです。対象アプリのルールを優先してください。必要な実装と使用例を取得し、導入先で検証してください。
