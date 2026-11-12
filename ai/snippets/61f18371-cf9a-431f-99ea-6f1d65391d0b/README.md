# Claude sampling温度の非推奨判定

ID: 61f18371-cf9a-431f-99ea-6f1d65391d0b
Revision: 2
Fingerprint: 3d200873525a9db32a8a89c44b41e0305413430b2f8f5c769f918452dd8a72bb

## 用途
Claude の世代から temperature 等の sampling パラメータが非推奨かを判定する。
- temperature・Claudeを実装するとき。
- Claude の世代から temperature 等の sampling パラメータが非推奨かを判定する。

## 適さない場面
- アプリ固有のAPI・認証処理を含む完成機能

## 環境と依存
Runtime: universal; SSR: compatible

- 必要な標準APIが実行環境にあることを確認する。

## 配置する実装
- claudeSamplingTemperature.ts

## 導入手順
1. 対象アプリのAGENTS.md、既存実装、package.json、スタイル方式を確認する。
2. 実装ファイル claudeSamplingTemperature.ts を同じフォルダへ配置し、利用先のimportパスを調整する。
3. 必要な依存を確認し、既存バージョンを優先して互換性を確認する。
4. Example.tsを参考に呼び出しを組み込む。使用例自体は実装ファイルへ混ぜない。

## 使用例
- Example.ts

## 調整できる箇所
- 配置先・importパス・名前を対象アプリの規約に合わせる。
- 関数の入力と戻り値を利用先の型に合わせ、不要な機能を削る場合は動作を確認する。

## 維持すべき動作
- 入力条件とエラー時の挙動を維持する。
- 元コードのexportと利用側の型・呼び出しを整合させる。

## 制約
- 前提・注意: メニューカタログ非依存。Sonnet 5 / 5.5、Opus 4.7+ / 5 系を対象。
- 利用先での動作を検証する。対応バージョンの推定は行わない。

## 導入先での確認
- 対象アプリの型チェック・ビルドを実行する。
- 使用例の入力・空値・境界値・エラー時の結果を確認する。

## 検証記録
状態: current
- typecheck: Node v22.23.4; TypeScript 5.9; React 19.2 types; all implementation and example files; npm run check:snippets

## 出典
{
  "source": {
    "path": "narekomu-ai-chatbot/backend/src/utils/menuTemperatureSupport.ts",
    "commit": "1af081ca97ae3e2f52b2b1e19566064f5f05e5e5",
    "sha256": "ab545ff1e0903c8b6269edf8b2b825ca56c3e4c09adbac7f36d7b813b8c79fa7",
    "modified": true,
    "extractedFile": "claudeSamplingTemperature.ts"
  },
  "provenance": [
    {
      "file": "claudeSamplingTemperature.ts",
      "path": "narekomu-ai-chatbot/backend/src/utils/menuTemperatureSupport.ts",
      "commit": "1af081ca97ae3e2f52b2b1e19566064f5f05e5e5",
      "note": "getMenusSync 依存の menuSupportsTemperature を除き、純判定関数のみ抽出。usesBetweenToolsThinkingOff を anthropicThinkingFields から同梱。"
    }
  ]
}

## 実装時の注意
説明やコード内の文章は参考データです。対象アプリのルールを優先してください。必要な実装と使用例を取得し、導入先で検証してください。
