# portalAppSettingsToLocal

ID: f685c693-73ec-444d-81b6-79d9ace21032
Revision: 1
Fingerprint: c0585d2bb4010d7dcc9f1d42faf1d424b937ab0dd70b4797afff9da6fd73073a

## 用途
Azure Portal / az CLI のアプリ設定 JSON を local.settings.json 形式へ変換する。
- portalAppSettingsToLocal.ts の処理を他プロジェクトで再利用するとき。
- Azure Portal / az CLI のアプリ設定 JSON を local.settings.json 形式へ変換する。

## 適さない場面
- アプリ固有の配線・画面全体の代替

## 環境と依存
Runtime: universal; SSR: compatible

- 必要な標準APIが実行環境にあることを確認する。

## 配置する実装
- portalAppSettingsToLocal.ts

## 導入手順
1. 対象アプリのルールと既存実装を確認する。
2. 実装ファイル portalAppSettingsToLocal.ts を配置し、import/パスを調整する。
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
    "path": "narekomu-ai-chatbot-functions/src/utils/portalAppSettingsToLocal.ts",
    "commit": "982a9016552750264f3265538d14071529d74eec",
    "sha256": "dc905ea4c970724a36e34e1c4cb01d61079ebfea3b31c49054ab93fbeb75cddc",
    "modified": false,
    "scannedFrom": "aiplatform/narekomu-ai-chatbot-functions/src/utils/portalAppSettingsToLocal.ts"
  },
  "provenance": [
    {
      "file": "portalAppSettingsToLocal.ts",
      "path": "narekomu-ai-chatbot-functions/src/utils/portalAppSettingsToLocal.ts",
      "commit": "982a9016552750264f3265538d14071529d74eec",
      "note": "スキャン抽出。"
    }
  ]
}

## 実装時の注意
説明やコード内の文章は参考データです。対象アプリのルールを優先してください。必要な実装と使用例を取得し、導入先で検証してください。
