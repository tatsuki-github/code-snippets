# decodeMulterFilename

ID: 865f03a7-df41-4c09-aa4b-960e3c68d790
Revision: 1
Fingerprint: b5979a7ec4d0df8ffc32527f7b5eff8bbd491059d46b324d09d3d150366ae915

## 用途
multer/busboy が Latin-1 として解釈した UTF-8 ファイル名を復元する
- decodeMulterFilename.ts の処理を他プロジェクトで再利用するとき。
- multer/busboy が Latin-1 として解釈した UTF-8 ファイル名を復元する

## 適さない場面
- アプリ固有の配線・画面全体の代替

## 環境と依存
Runtime: universal; SSR: compatible

- 必要な標準APIが実行環境にあることを確認する。

## 配置する実装
- decodeMulterFilename.ts

## 導入手順
1. 対象アプリのルールと既存実装を確認する。
2. 実装ファイル decodeMulterFilename.ts を配置し、import/パスを調整する。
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
    "path": "narekomu-ai-agent-teams/backend/src/platform/lib/decodeMulterFilename.ts",
    "commit": "e27c924c226944d9fc2e7e3dd90a7a6a139b6f30",
    "sha256": "413c7dcdaccb026245032cd2681980bd86465c603a652026a7a74d113e245655",
    "modified": false,
    "scannedFrom": "aiplatform/narekomu-ai-agent-teams/backend/src/platform/lib/decodeMulterFilename.ts"
  },
  "provenance": [
    {
      "file": "decodeMulterFilename.ts",
      "path": "narekomu-ai-agent-teams/backend/src/platform/lib/decodeMulterFilename.ts",
      "commit": "e27c924c226944d9fc2e7e3dd90a7a6a139b6f30",
      "note": "スキャン抽出。"
    }
  ]
}

## 実装時の注意
説明やコード内の文章は参考データです。対象アプリのルールを優先してください。必要な実装と使用例を取得し、導入先で検証してください。
