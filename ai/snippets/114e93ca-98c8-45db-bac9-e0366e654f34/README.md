# inspectorSections

ID: 114e93ca-98c8-45db-bac9-e0366e654f34
Revision: 1
Fingerprint: 9f7d91900c62d537fccedbebb834c3ead774ffc10b85709a3a634e4839492eb5

## 用途
右サイドバー（インスペクタ）の折りたたみの開閉状態を覚える。
- inspectorSections.ts の処理を他プロジェクトで再利用するとき。
- 右サイドバー（インスペクタ）の折りたたみの開閉状態を覚える。

## 適さない場面
- アプリ固有の配線・画面全体の代替

## 環境と依存
Runtime: universal; SSR: compatible

- 必要な標準APIが実行環境にあることを確認する。

## 配置する実装
- inspectorSections.ts

## 導入手順
1. 対象アプリのルールと既存実装を確認する。
2. 実装ファイル inspectorSections.ts を配置し、import/パスを調整する。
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
    "path": "narekomu-ai-console/frontend/src/features/knowledge-graph/lib/inspectorSections.ts",
    "commit": "c1e216b1696edbfeabe67dc5c2c68dd521797c59",
    "sha256": "0b743609a7756507c1094fc32d486974ff5ace018e28e1c85c024816971770d0",
    "modified": false,
    "scannedFrom": "aiplatform/narekomu-ai-console/frontend/src/features/knowledge-graph/lib/inspectorSections.ts"
  },
  "provenance": [
    {
      "file": "inspectorSections.ts",
      "path": "narekomu-ai-console/frontend/src/features/knowledge-graph/lib/inspectorSections.ts",
      "commit": "c1e216b1696edbfeabe67dc5c2c68dd521797c59",
      "note": "スキャン抽出。"
    }
  ]
}

## 実装時の注意
説明やコード内の文章は参考データです。対象アプリのルールを優先してください。必要な実装と使用例を取得し、導入先で検証してください。
