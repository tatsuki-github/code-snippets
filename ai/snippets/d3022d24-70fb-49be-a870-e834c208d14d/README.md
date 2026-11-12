# ciamOpaqueHint

ID: d3022d24-70fb-49be-a870-e834c208d14d
Revision: 1
Fingerprint: ee3b99ea04e647c0c99f7d186f3458bb3c35a958f67d34268e343f592d63e4de

## 用途
CIAM opaque login_hint (ID token optional claim). Must not be email/UPN — those route to MSA federation.
- ciamOpaqueHint.ts の処理を他プロジェクトで再利用するとき。
- CIAM opaque login_hint (ID token optional claim). Must not be email/UPN — those route to MSA federation.

## 適さない場面
- アプリ固有の配線・画面全体の代替

## 環境と依存
Runtime: universal; SSR: compatible

- 必要な標準APIが実行環境にあることを確認する。

## 配置する実装
- ciamOpaqueHint.ts

## 導入手順
1. 対象アプリのルールと既存実装を確認する。
2. 実装ファイル ciamOpaqueHint.ts を配置し、import/パスを調整する。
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
    "path": "narekomu-ai-auth/backend/src/utils/ciamOpaqueHint.ts",
    "commit": "9434a46f6f6b1c69b6d5ce6587f9085d906d5127",
    "sha256": "f7493ace37470d9de9c9ca67ddd3b9f5e280250b9587adc27291dbd8371fe3d2",
    "modified": false,
    "scannedFrom": "aiplatform/narekomu-ai-auth/backend/src/utils/ciamOpaqueHint.ts"
  },
  "provenance": [
    {
      "file": "ciamOpaqueHint.ts",
      "path": "narekomu-ai-auth/backend/src/utils/ciamOpaqueHint.ts",
      "commit": "9434a46f6f6b1c69b6d5ce6587f9085d906d5127",
      "note": "スキャン抽出。"
    }
  ]
}

## 実装時の注意
説明やコード内の文章は参考データです。対象アプリのルールを優先してください。必要な実装と使用例を取得し、導入先で検証してください。
