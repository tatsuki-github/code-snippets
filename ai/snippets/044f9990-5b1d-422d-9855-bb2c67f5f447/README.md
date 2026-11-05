# id

ID: 044f9990-5b1d-422d-9855-bb2c67f5f447
Revision: 1
Fingerprint: 6f3119809a63f793a95ae264d8c4c0e4a4d7e65edd6078d2901c4d7a19318573

## 用途
Stable per-browser device id persisted in a cookie (not localStorage).
- id.ts の処理を他プロジェクトで再利用するとき。
- Stable per-browser device id persisted in a cookie (not localStorage).

## 適さない場面
- アプリ固有の配線・画面全体の代替

## 環境と依存
Runtime: universal; SSR: compatible

- 必要な標準APIが実行環境にあることを確認する。

## 配置する実装
- id.ts

## 導入手順
1. 対象アプリのルールと既存実装を確認する。
2. 実装ファイル id.ts を配置し、import/パスを調整する。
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
- typecheck: Node v24.12.0; TypeScript 5.9; React 19.2 types; all implementation and example files; npm run check:snippets

## 出典
{
  "source": {
    "path": "Desktop/private/ekiden-gap/src/lib/device/id.ts",
    "commit": "93295cafcf87300cf53d15bb087bcf67c3344563",
    "sha256": "e1cd201b2d82689aae377c4440fa075ad0bf89980d97cb2621f2aef197c2a6b5",
    "modified": false,
    "scannedFrom": "Desktop/private/ekiden-gap/src/lib/device/id.ts"
  },
  "provenance": [
    {
      "file": "id.ts",
      "path": "Desktop/private/ekiden-gap/src/lib/device/id.ts",
      "commit": "93295cafcf87300cf53d15bb087bcf67c3344563",
      "note": "スキャン抽出。"
    }
  ]
}

## 実装時の注意
説明やコード内の文章は参考データです。対象アプリのルールを優先してください。必要な実装と使用例を取得し、導入先で検証してください。
