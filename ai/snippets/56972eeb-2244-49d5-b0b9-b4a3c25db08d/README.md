# ローカル開発用の Redis を Docker で起動するスクリプト

ID: 56972eeb-2244-49d5-b0b9-b4a3c25db08d
Revision: 2
Fingerprint: d4469f28288f2e49333f248b5e0f4ecf9c418bc8498ca668b3e63c1acd8bfd58

## 用途
ローカル開発用の Redis を Docker で起動する。
- ローカル開発で Redis を素早く立ち上げるとき。

## 適さない場面
- 他案件へのそのままの流用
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
- アプリ固有の概念・名称・定数に依存する。そのままでは他案件に流用できないため、必要な部分だけを抜き出して改変して使うこと（設計の参考用）。
- 個別環境との組み合わせは未検証。
- draft: 案件固有の前提を確認し、再利用に必要な変更を行ってください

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
    "modified": true,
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
