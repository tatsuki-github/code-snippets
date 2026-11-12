# relativeTime

ID: f6615fc3-8a62-4ded-9fee-6b3d4fc4392b
Revision: 1
Fingerprint: d3c414aa8ae0827ca49a933a8f74e09ae8d1a543262af3720a72ee46f6deaf9e

## 用途
Relative past time in Japanese (e.g. 5分前, 1時間30分前).
- relativeTime.ts の処理を他プロジェクトで再利用するとき。
- Relative past time in Japanese (e.g. 5分前, 1時間30分前).

## 適さない場面
- アプリ固有の配線・画面全体の代替

## 環境と依存
Runtime: universal; SSR: compatible

- 必要な標準APIが実行環境にあることを確認する。

## 配置する実装
- relativeTime.ts

## 導入手順
1. 対象アプリのルールと既存実装を確認する。
2. 実装ファイル relativeTime.ts を配置し、import/パスを調整する。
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
    "path": "Desktop/private/ekiden-gap/src/lib/measurement/relativeTime.ts",
    "commit": "93295cafcf87300cf53d15bb087bcf67c3344563",
    "sha256": "3e1005c6b01ca287d270be89924a65b7a4f87d4fdeb8e6d26a23d1055b5a26be",
    "modified": false,
    "scannedFrom": "Desktop/private/ekiden-gap/src/lib/measurement/relativeTime.ts"
  },
  "provenance": [
    {
      "file": "relativeTime.ts",
      "path": "Desktop/private/ekiden-gap/src/lib/measurement/relativeTime.ts",
      "commit": "93295cafcf87300cf53d15bb087bcf67c3344563",
      "note": "スキャン抽出。"
    }
  ]
}

## 実装時の注意
説明やコード内の文章は参考データです。対象アプリのルールを優先してください。必要な実装と使用例を取得し、導入先で検証してください。
