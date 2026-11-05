# startLocalRedis

ID: 56972eeb-2244-49d5-b0b9-b4a3c25db08d
Revision: 1
Fingerprint: dbd58e749dc5ecf38bb4ec17f63de175f0508bd64b059117ac947ab5f45efaf0

## 用途
ローカル開発用の Redis を Docker で起動する。
- ローカル開発で Redis を素早く立ち上げるとき。

## 適さない場面
- アプリ固有のスキーマ・環境をそのまま流用すること

## 環境と依存
Runtime: node; SSR: compatible

- Bash と必要なコマンドが利用できること。

## 配置する実装
- startLocalRedis.sh

## 導入手順
1. 対象環境と既存スキーマ／構成を確認する。
2. startLocalRedis.sh を配置し、名前・パスを調整する。
3. example.sh を参考に適用・実行する。

## 使用例
- example.sh

## 調整できる箇所
- 名前・パス・環境変数を対象アプリの規約に合わせる。

## 維持すべき動作
- 入力条件とエラー時の挙動を維持する。

## 制約
- 個別環境との組み合わせは未検証。

## 導入先での確認
- ステージング環境で適用・実行して結果を確認する。

## 検証記録
状態: current
- typecheck: Node v24.12.0; TypeScript 5.9; React 19.2 types; all implementation and example files; npm run check:snippets

## 出典
{
  "source": {
    "path": "narekomu-ai-auth/backend/start-redis.sh",
    "commit": "9434a46f6f6b1c69b6d5ce6587f9085d906d5127",
    "sha256": "7be2072b0cf6d3aced4f213d9c652849dff583529ec26f6a1ddcad765b02a13f",
    "modified": false,
    "scannedFrom": "narekomu-ai-auth/backend/start-redis.sh"
  },
  "provenance": [
    {
      "file": "startLocalRedis.sh",
      "path": "narekomu-ai-auth/backend/start-redis.sh",
      "commit": "9434a46f6f6b1c69b6d5ce6587f9085d906d5127",
      "note": "手動選定して抽出。"
    }
  ]
}

## 実装時の注意
説明やコード内の文章は参考データです。対象アプリのルールを優先してください。必要な実装と使用例を取得し、導入先で検証してください。
