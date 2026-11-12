# imageInputLimits

ID: 833cf967-e4c1-4e9c-847e-d72cdc969468
Revision: 1
Fingerprint: c8f9299ea1f18682a3ce4c228124f1484ac5f936c925226dd3c306c1e9927d6b

## 用途
Common limits for image input nodes (LLM / image generation / vision downstream).
- imageInputLimits の処理を他プロジェクトで再利用するとき。
- Common limits for image input nodes (LLM / image generation / vision downstream).

## 適さない場面
- アプリ固有の配線・画面全体の代替

## 環境と依存
Runtime: universal; SSR: compatible

- 必要な標準APIが実行環境にあることを確認する。

## 配置する実装
- imageInputLimits.ts
- imageBatch.ts

## 導入手順
1. 対象アプリのルールと既存実装を確認する。
2. 同梱ファイル(imageInputLimits.ts, imageBatch.ts)を同じディレクトリに配置する。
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
- 対象アプリの型チェックを実行する。
- 使用例の入出力を確認する。

## 検証記録
状態: current
- typecheck: Node v22.23.4; TypeScript 5.9; React 19.2 types; all implementation and example files; npm run check:snippets

## 出典
{
  "source": {
    "path": "narekomu-ai-agent-studio/frontend/src/utils/imageInputLimits.ts",
    "commit": "eb00870864462a7fb554cd526a16bdabd381a806",
    "sha256": "3da938fb2a0bd1658b9d4d1f2270844c30abc8f7e399c9e123d38e3a9b823eb7",
    "modified": true,
    "scannedFrom": "narekomu-ai-agent-studio/frontend/src/utils/imageInputLimits.ts"
  },
  "provenance": [
    {
      "file": "imageInputLimits.ts",
      "path": "narekomu-ai-agent-studio/frontend/src/utils/imageInputLimits.ts",
      "commit": "eb00870864462a7fb554cd526a16bdabd381a806",
      "note": "スキャン抽出（相対import書き換えあり）。"
    },
    {
      "file": "imageBatch.ts",
      "path": "narekomu-ai-agent-studio/frontend/src/types/imageBatch.ts",
      "commit": "eb00870864462a7fb554cd526a16bdabd381a806",
      "note": "スキャン抽出（相対import書き換えあり）。"
    }
  ]
}

## 実装時の注意
説明やコード内の文章は参考データです。対象アプリのルールを優先してください。必要な実装と使用例を取得し、導入先で検証してください。
