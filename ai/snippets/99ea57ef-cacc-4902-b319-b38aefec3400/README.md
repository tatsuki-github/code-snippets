# imeHandler

ID: 99ea57ef-cacc-4902-b319-b38aefec3400
Revision: 2
Fingerprint: 48923c040f5c88a072f763accfdbd36d0b8379d9c64222438152c6c6e480fec2

## 用途
Initialize global IME handling for all inputs and textareas
- imeHandler.ts の処理を他プロジェクトで再利用するとき。
- Initialize global IME handling for all inputs and textareas

## 適さない場面
- アプリ固有の配線・画面全体の代替

## 環境と依存
Runtime: browser; SSR: compatible

- ブラウザで使用する（window / document / navigator などの DOM API を使う）。

## 配置する実装
- imeHandler.ts

## 導入手順
1. 対象アプリのルールと既存実装を確認する。
2. 実装ファイル imeHandler.ts を配置し、import/パスを調整する。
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
    "path": "narekomu-ai-agent-studio/frontend/src/utils/imeHandler.ts",
    "commit": "2d2849b5a561c0f279762d96d407200be614d803",
    "sha256": "53d8d07f37d43fe733fcef0d8b098bbfbdb63b79d405dae3c4fb6d6941cdca34",
    "modified": false,
    "scannedFrom": "aiplatform/narekomu-ai-agent-studio/frontend/src/utils/imeHandler.ts"
  },
  "provenance": [
    {
      "file": "imeHandler.ts",
      "path": "narekomu-ai-agent-studio/frontend/src/utils/imeHandler.ts",
      "commit": "2d2849b5a561c0f279762d96d407200be614d803",
      "note": "スキャン抽出。"
    }
  ]
}

## 実装時の注意
説明やコード内の文章は参考データです。対象アプリのルールを優先してください。必要な実装と使用例を取得し、導入先で検証してください。
