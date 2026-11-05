# displayLabel

ID: e439f050-4a38-4c42-b08a-c184abf1a361
Revision: 1
Fingerprint: bc5767f6e86d081bc8d34618c75effdcea20c4c25dc3716c393a310683f9e6b9

## 用途
Max grapheme-ish units for concept labels drawn on the Canvas / NVL.
- displayLabel.ts の処理を他プロジェクトで再利用するとき。
- Max grapheme-ish units for concept labels drawn on the Canvas / NVL.

## 適さない場面
- アプリ固有の配線・画面全体の代替

## 環境と依存
Runtime: universal; SSR: compatible

- 必要な標準APIが実行環境にあることを確認する。

## 配置する実装
- displayLabel.ts

## 導入手順
1. 対象アプリのルールと既存実装を確認する。
2. 実装ファイル displayLabel.ts を配置し、import/パスを調整する。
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
    "path": "rd-knowledge-graph/frontend/src/lib/displayLabel.ts",
    "commit": "35c28e3ea8a37736f74702c55661a01b4cedb159",
    "sha256": "ac4958c695ba88afe51f37cc7634068cbd2e6f1735e958b5dbf0007f0aa8aba3",
    "modified": false,
    "scannedFrom": "aiplatform/rd-knowledge-graph/frontend/src/lib/displayLabel.ts"
  },
  "provenance": [
    {
      "file": "displayLabel.ts",
      "path": "rd-knowledge-graph/frontend/src/lib/displayLabel.ts",
      "commit": "35c28e3ea8a37736f74702c55661a01b4cedb159",
      "note": "スキャン抽出。"
    }
  ]
}

## 実装時の注意
説明やコード内の文章は参考データです。対象アプリのルールを優先してください。必要な実装と使用例を取得し、導入先で検証してください。
