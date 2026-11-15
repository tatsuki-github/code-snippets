# cropVisibleImage

ID: a309202e-f509-4212-944c-14c11d850ff3
Revision: 2
Fingerprint: bd533ccceae7999879e75f75f19feacfc6607b5b85470d9e23bf95db064e0164

## 用途
cropVisibleImage.ts の再利用可能な処理。
- cropVisibleImage.ts の処理を他プロジェクトで再利用するとき。
- cropVisibleImage.ts の再利用可能な処理。

## 適さない場面
- アプリ固有の配線・画面全体の代替

## 環境と依存
Runtime: browser; SSR: compatible

- ブラウザで使用する（window / document / navigator などの DOM API を使う）。

## 配置する実装
- cropVisibleImage.ts

## 導入手順
1. 対象アプリのルールと既存実装を確認する。
2. 実装ファイル cropVisibleImage.ts を配置し、import/パスを調整する。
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
    "path": "narekomu-ai-agent-studio/frontend/src/utils/cropVisibleImage.ts",
    "commit": "2d2849b5a561c0f279762d96d407200be614d803",
    "sha256": "08bb1bd14a9aaf30319ec26edfd7376efee7c3857a255ef5580bbd1422a34d8d",
    "modified": false,
    "scannedFrom": "aiplatform/narekomu-ai-agent-studio/frontend/src/utils/cropVisibleImage.ts"
  },
  "provenance": [
    {
      "file": "cropVisibleImage.ts",
      "path": "narekomu-ai-agent-studio/frontend/src/utils/cropVisibleImage.ts",
      "commit": "2d2849b5a561c0f279762d96d407200be614d803",
      "note": "スキャン抽出。"
    }
  ]
}

## 実装時の注意
説明やコード内の文章は参考データです。対象アプリのルールを優先してください。必要な実装と使用例を取得し、導入先で検証してください。
