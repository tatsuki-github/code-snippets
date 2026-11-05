# chatQueryParams

ID: ded59a2e-af27-4072-b648-adc7f6cbae13
Revision: 1
Fingerprint: f69d575676fc4305f6cae2fb22fb73ed9c219979877eaafe8675bc697c4bab53

## 用途
Canonical chat query key order (path 化後は UI 状態のみ).
- chatQueryParams.ts の処理を他プロジェクトで再利用するとき。
- Canonical chat query key order (path 化後は UI 状態のみ).

## 適さない場面
- アプリ固有の配線・画面全体の代替

## 環境と依存
Runtime: universal; SSR: compatible

- 必要な標準APIが実行環境にあることを確認する。

## 配置する実装
- chatQueryParams.ts

## 導入手順
1. 対象アプリのルールと既存実装を確認する。
2. 実装ファイル chatQueryParams.ts を配置し、import/パスを調整する。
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
    "path": "narekomu-ai-chatbot/frontend/src/utils/chatQueryParams.ts",
    "commit": "1af081ca97ae3e2f52b2b1e19566064f5f05e5e5",
    "sha256": "009bbef19fed3b2c86d5a9b8dc8db836e6de15f5f29ecb8b283c79cdba07cf0b",
    "modified": false,
    "scannedFrom": "aiplatform/narekomu-ai-chatbot/frontend/src/utils/chatQueryParams.ts"
  },
  "provenance": [
    {
      "file": "chatQueryParams.ts",
      "path": "narekomu-ai-chatbot/frontend/src/utils/chatQueryParams.ts",
      "commit": "1af081ca97ae3e2f52b2b1e19566064f5f05e5e5",
      "note": "スキャン抽出。"
    }
  ]
}

## 実装時の注意
説明やコード内の文章は参考データです。対象アプリのルールを優先してください。必要な実装と使用例を取得し、導入先で検証してください。
