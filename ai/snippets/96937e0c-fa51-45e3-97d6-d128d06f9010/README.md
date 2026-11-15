# html

ID: 96937e0c-fa51-45e3-97d6-d128d06f9010
Revision: 2
Fingerprint: a2ae2232aa1cf1256b06a6b7e188d10536581f69a6c916bd8025a0e8996f869c

## 用途
html.ts の再利用可能な処理。
- html.ts の処理を他プロジェクトで再利用するとき。
- html.ts の再利用可能な処理。

## 適さない場面
- アプリ固有の配線・画面全体の代替

## 環境と依存
Runtime: browser; SSR: compatible

- ブラウザで使用する（window / document / navigator などの DOM API を使う）。

## 配置する実装
- html.ts

## 導入手順
1. 対象アプリのルールと既存実装を確認する。
2. 実装ファイル html.ts を配置し、import/パスを調整する。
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
    "path": "narekomu-ai-agent-teams/frontend/src/agent-hub/utils/html.ts",
    "commit": "e27c924c226944d9fc2e7e3dd90a7a6a139b6f30",
    "sha256": "0a1b7caca1b2b5103c58e8411fb2385c587c44d28179a2091f1e34e2b099ffeb",
    "modified": false,
    "scannedFrom": "aiplatform/narekomu-ai-agent-teams/frontend/src/agent-hub/utils/html.ts"
  },
  "provenance": [
    {
      "file": "html.ts",
      "path": "narekomu-ai-agent-teams/frontend/src/agent-hub/utils/html.ts",
      "commit": "e27c924c226944d9fc2e7e3dd90a7a6a139b6f30",
      "note": "スキャン抽出。"
    }
  ]
}

## 実装時の注意
説明やコード内の文章は参考データです。対象アプリのルールを優先してください。必要な実装と使用例を取得し、導入先で検証してください。
