# markdownHtmlCache

ID: baada421-423e-4b43-8bb8-fda7e70412d8
Revision: 1
Fingerprint: 738586923996ff15242d75c90abcb4ea99fa674bb44d3bc1fa2662c826430c47

## 用途
Bounded LRU for markdown→HTML strings (frontend-memory M1).
- markdownHtmlCache.ts の処理を他プロジェクトで再利用するとき。
- Bounded LRU for markdown→HTML strings (frontend-memory M1).

## 適さない場面
- アプリ固有の配線・画面全体の代替

## 環境と依存
Runtime: universal; SSR: compatible

- 必要な標準APIが実行環境にあることを確認する。

## 配置する実装
- markdownHtmlCache.ts

## 導入手順
1. 対象アプリのルールと既存実装を確認する。
2. 実装ファイル markdownHtmlCache.ts を配置し、import/パスを調整する。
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
    "path": "narekomu-ai-agent-studio/frontend/src/utils/markdownHtmlCache.ts",
    "commit": "2d2849b5a561c0f279762d96d407200be614d803",
    "sha256": "6ac42ecf3ace7cd787ad14869e7b2cd61c0b8e1a2570660006218aaab4769ca5",
    "modified": false,
    "scannedFrom": "aiplatform/narekomu-ai-agent-studio/frontend/src/utils/markdownHtmlCache.ts"
  },
  "provenance": [
    {
      "file": "markdownHtmlCache.ts",
      "path": "narekomu-ai-agent-studio/frontend/src/utils/markdownHtmlCache.ts",
      "commit": "2d2849b5a561c0f279762d96d407200be614d803",
      "note": "スキャン抽出。"
    }
  ]
}

## 実装時の注意
説明やコード内の文章は参考データです。対象アプリのルールを優先してください。必要な実装と使用例を取得し、導入先で検証してください。
