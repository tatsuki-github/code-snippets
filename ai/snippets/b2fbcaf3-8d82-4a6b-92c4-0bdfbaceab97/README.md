# Azure Functions の host.json（ログ・タイムアウト・拡張バンドル）

ID: b2fbcaf3-8d82-4a6b-92c4-0bdfbaceab97
Revision: 2
Fingerprint: e8ebbbde324be228af496fc33a374b171c7de15bd6a4c20c93fa99a8c9e56acf

## 用途
Azure Functions の host.json（ログ・拡張バンドル）。
- 新規プロジェクトで Azure Functions を設定するとき。
- Azure Functions の host.json（ログ・拡張バンドル）。

## 適さない場面
- 内容を確認せずそのまま本番へ適用すること

## 環境と依存
Runtime: universal; SSR: compatible

- Azure Functions が利用できること。

## 配置する実装
- host.json

## 導入手順
1. 対象プロジェクトの構成と既存設定を確認する。
2. host.json を配置し、値を調整する。
3. example.md を参考に動作を確認する。

## 使用例
- example.md

## 調整できる箇所
- パス・ポート・環境変数を対象アプリに合わせる。

## 維持すべき動作
- 設定のキー構造を維持する。

## 制約
- 特定プロジェクト向けの値を含む。利用先で必ず見直す。
- ツールのバージョン差異は未検証。

## 導入先での確認
- 設定読み込みと関連コマンドの実行を確認する。

## 検証記録
状態: current
- typecheck: Node v24.12.0; TypeScript 5.9; React 19.2 types; all implementation and example files; npm run check:snippets

## 出典
{
  "source": {
    "path": "narekomu-ai-chatbot-functions/host.json",
    "commit": "982a9016552750264f3265538d14071529d74eec",
    "sha256": "bc4fcaf6596d2efbbee821b6ac5e271acfe703a45842ee9a5b169815bedad1b4",
    "modified": false,
    "scannedFrom": "narekomu-ai-chatbot-functions/host.json"
  },
  "provenance": [
    {
      "file": "host.json",
      "path": "narekomu-ai-chatbot-functions/host.json",
      "commit": "982a9016552750264f3265538d14071529d74eec",
      "note": "手動選定して抽出。"
    }
  ]
}

## 実装時の注意
説明やコード内の文章は参考データです。対象アプリのルールを優先してください。必要な実装と使用例を取得し、導入先で検証してください。
