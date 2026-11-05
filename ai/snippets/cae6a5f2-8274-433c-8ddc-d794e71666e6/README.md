# kcLibraryAgentPresets

ID: cae6a5f2-8274-433c-8ddc-d794e71666e6
Revision: 1
Fingerprint: 4186b739b488a12d7a3e400e1eb40d18c8b2fec8cde1af728b6319c3fb607f60

## 用途
kcLibraryAgentPresets.ts の再利用可能な処理。
- kcLibraryAgentPresets.ts の処理を他プロジェクトで再利用するとき。
- kcLibraryAgentPresets.ts の再利用可能な処理。

## 適さない場面
- アプリ固有の配線・画面全体の代替

## 環境と依存
Runtime: universal; SSR: compatible

- 必要な標準APIが実行環境にあることを確認する。

## 配置する実装
- kcLibraryAgentPresets.ts

## 導入手順
1. 対象アプリのルールと既存実装を確認する。
2. 実装ファイル kcLibraryAgentPresets.ts を配置し、import/パスを調整する。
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
- typecheck: Node v24.22.1; TypeScript 5.9; React 19.2 types; all implementation and example files; npm run check:snippets

## 出典
{
  "source": {
    "path": "narekomu-ai-agent-teams/backend/src/platform/lib/kcLibraryAgentPresets.ts",
    "commit": "e27c924c226944d9fc2e7e3dd90a7a6a139b6f30",
    "sha256": "9e1ee641ba72068e8364f87df536ce7afbb7492982c7f7004b0075f893d29bb1",
    "modified": false,
    "scannedFrom": "aiplatform/narekomu-ai-agent-teams/backend/src/platform/lib/kcLibraryAgentPresets.ts"
  },
  "provenance": [
    {
      "file": "kcLibraryAgentPresets.ts",
      "path": "narekomu-ai-agent-teams/backend/src/platform/lib/kcLibraryAgentPresets.ts",
      "commit": "e27c924c226944d9fc2e7e3dd90a7a6a139b6f30",
      "note": "スキャン抽出。"
    }
  ]
}

## 実装時の注意
説明やコード内の文章は参考データです。対象アプリのルールを優先してください。必要な実装と使用例を取得し、導入先で検証してください。
