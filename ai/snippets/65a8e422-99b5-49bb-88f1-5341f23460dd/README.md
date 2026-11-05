# nonLastAssistantTurnUpsertError

ID: 65a8e422-99b5-49bb-88f1-5341f23460dd
Revision: 1
Fingerprint: caafd25ecc8ddee064deef77e1a94e123043d426d99096e8be5aadf99d018da7

## 用途
backend assertLastAssistantTurnUpsert と同一
- nonLastAssistantTurnUpsertError.ts の処理を他プロジェクトで再利用するとき。
- backend assertLastAssistantTurnUpsert と同一

## 適さない場面
- アプリ固有の配線・画面全体の代替

## 環境と依存
Runtime: universal; SSR: compatible

- 必要な標準APIが実行環境にあることを確認する。

## 配置する実装
- nonLastAssistantTurnUpsertError.ts

## 導入手順
1. 対象アプリのルールと既存実装を確認する。
2. 実装ファイル nonLastAssistantTurnUpsertError.ts を配置し、import/パスを調整する。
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
    "path": "narekomu-ai-chatbot/frontend/src/utils/nonLastAssistantTurnUpsertError.ts",
    "commit": "1af081ca97ae3e2f52b2b1e19566064f5f05e5e5",
    "sha256": "3d35f6e78fb9bbf8023fc14e6ed191aea68004c02e6e2f768652703e82547a8e",
    "modified": false,
    "scannedFrom": "aiplatform/narekomu-ai-chatbot/frontend/src/utils/nonLastAssistantTurnUpsertError.ts"
  },
  "provenance": [
    {
      "file": "nonLastAssistantTurnUpsertError.ts",
      "path": "narekomu-ai-chatbot/frontend/src/utils/nonLastAssistantTurnUpsertError.ts",
      "commit": "1af081ca97ae3e2f52b2b1e19566064f5f05e5e5",
      "note": "スキャン抽出。"
    }
  ]
}

## 実装時の注意
説明やコード内の文章は参考データです。対象アプリのルールを優先してください。必要な実装と使用例を取得し、導入先で検証してください。
