# qualityText

ID: fa474875-0eef-499a-8f29-6f4618e56813
Revision: 1
Fingerprint: 2ff1ec868984e6458f03598aacec937a44cc930a49132c7a95597049a1c4a303

## 用途
qualityText.ts の再利用可能な処理。
- qualityText.ts の処理を他プロジェクトで再利用するとき。
- qualityText.ts の再利用可能な処理。

## 適さない場面
- アプリ固有の配線・画面全体の代替

## 環境と依存
Runtime: universal; SSR: compatible

- 必要な標準APIが実行環境にあることを確認する。

## 配置する実装
- qualityText.ts

## 導入手順
1. 対象アプリのルールと既存実装を確認する。
2. 実装ファイル qualityText.ts を配置し、import/パスを調整する。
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
    "path": "narekomu-ai-agent-teams/frontend/src/agent-hub/utils/qualityText.ts",
    "commit": "e27c924c226944d9fc2e7e3dd90a7a6a139b6f30",
    "sha256": "01fdc23e2ca821e5f13f1cc5625297227aed7837086d90e2a7d5b8c56cc3955b",
    "modified": false,
    "scannedFrom": "aiplatform/narekomu-ai-agent-teams/frontend/src/agent-hub/utils/qualityText.ts"
  },
  "provenance": [
    {
      "file": "qualityText.ts",
      "path": "narekomu-ai-agent-teams/frontend/src/agent-hub/utils/qualityText.ts",
      "commit": "e27c924c226944d9fc2e7e3dd90a7a6a139b6f30",
      "note": "スキャン抽出。"
    }
  ]
}

## 実装時の注意
説明やコード内の文章は参考データです。対象アプリのルールを優先してください。必要な実装と使用例を取得し、導入先で検証してください。
