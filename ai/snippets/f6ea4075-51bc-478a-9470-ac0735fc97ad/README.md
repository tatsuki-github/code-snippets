# sourceKind

ID: f6ea4075-51bc-478a-9470-ac0735fc97ad
Revision: 1
Fingerprint: bff43e1e91b8c6d8ecef7040b7a5ca77d851f92ad654b8a9ea92fc3882613a52

## 用途
Map FlowViewer display mode → conversion source kind.
- sourceKind の処理を他プロジェクトで再利用するとき。
- Map FlowViewer display mode → conversion source kind.

## 適さない場面
- アプリ固有の配線・画面全体の代替

## 環境と依存
Runtime: universal; SSR: compatible

- 必要な標準APIが実行環境にあることを確認する。

## 配置する実装
- sourceKind.ts
- detectDisplayMode.ts

## 導入手順
1. 対象アプリのルールと既存実装を確認する。
2. 同梱ファイル(sourceKind.ts, detectDisplayMode.ts)を同じディレクトリに配置する。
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
- typecheck: Node v24.12.0; TypeScript 5.9; React 19.2 types; all implementation and example files; npm run check:snippets

## 出典
{
  "source": {
    "path": "narekomu-ai-agent-studio/frontend/src/utils/downloadConvert/sourceKind.ts",
    "commit": "eb00870864462a7fb554cd526a16bdabd381a806",
    "sha256": "cc29357170ff352ea88f3a600735342db81566051939f7627d8bb725f9b944e7",
    "modified": true,
    "scannedFrom": "narekomu-ai-agent-studio/frontend/src/utils/downloadConvert/sourceKind.ts"
  },
  "provenance": [
    {
      "file": "sourceKind.ts",
      "path": "narekomu-ai-agent-studio/frontend/src/utils/downloadConvert/sourceKind.ts",
      "commit": "eb00870864462a7fb554cd526a16bdabd381a806",
      "note": "スキャン抽出（相対import書き換えあり）。"
    },
    {
      "file": "detectDisplayMode.ts",
      "path": "narekomu-ai-agent-studio/frontend/src/utils/detectDisplayMode.ts",
      "commit": "eb00870864462a7fb554cd526a16bdabd381a806",
      "note": "スキャン抽出（相対import書き換えあり）。"
    }
  ]
}

## 実装時の注意
説明やコード内の文章は参考データです。対象アプリのルールを優先してください。必要な実装と使用例を取得し、導入先で検証してください。
