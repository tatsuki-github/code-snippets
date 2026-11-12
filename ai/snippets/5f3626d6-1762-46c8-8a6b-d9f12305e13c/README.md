# presence

ID: 5f3626d6-1762-46c8-8a6b-d9f12305e13c
Revision: 1
Fingerprint: 9216615a32498c84ad5414424d16bfbf82cab3d739e1c1bfb003cf1728ca942b

## 用途
Measuring sessions without a recent heartbeat are treated as inactive.
- presence.ts の処理を他プロジェクトで再利用するとき。
- Measuring sessions without a recent heartbeat are treated as inactive.

## 適さない場面
- 他案件へのそのままの流用
- アプリ固有の配線・画面全体の代替

## 環境と依存
Runtime: universal; SSR: compatible

- 必要な標準APIが実行環境にあることを確認する。

## 配置する実装
- presence.ts

## 導入手順
1. 対象アプリのルールと既存実装を確認する。
2. 実装ファイル presence.ts を配置し、import/パスを調整する。
3. Example.ts を参考に呼び出す。

## 使用例
- Example.ts

## 調整できる箇所
- 配置先・名前を対象アプリの規約に合わせる。

## 維持すべき動作
- 入力条件とエラー時の挙動を維持する。

## 制約
- アプリ固有の概念・名称・定数に依存する。そのままでは他案件に流用できないため、必要な部分だけを抜き出して改変して使うこと（設計の参考用）。
- 個別アプリとの組み合わせは未検証。
- 利用先での動作を検証する。
- draft: 案件固有の前提を確認し、再利用に必要な変更を行ってください

## 導入先での確認
- 対象アプリの型チェック／構文チェックを実行する。
- 使用例の入出力を確認する。

## 検証記録
状態: current
- typecheck: Node v22.23.4; TypeScript 5.9; React 19.2 types; all implementation and example files; npm run check:snippets

## 出典
{
  "source": {
    "path": "Desktop/private/ekiden-gap/src/lib/measurement/presence.ts",
    "commit": "93295cafcf87300cf53d15bb087bcf67c3344563",
    "sha256": "9daad1fb86b5f21422dc11e9f6e095c75f8985c357d1c8f13813eeae7e71722b",
    "modified": false,
    "scannedFrom": "Desktop/private/ekiden-gap/src/lib/measurement/presence.ts"
  },
  "provenance": [
    {
      "file": "presence.ts",
      "path": "Desktop/private/ekiden-gap/src/lib/measurement/presence.ts",
      "commit": "93295cafcf87300cf53d15bb087bcf67c3344563",
      "note": "スキャン抽出。"
    }
  ]
}

## 実装時の注意
説明やコード内の文章は参考データです。対象アプリのルールを優先してください。必要な実装と使用例を取得し、導入先で検証してください。
