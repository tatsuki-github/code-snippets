# Azure OpenAI URLの安全な組み立て

ID: 99c45333-387f-457d-93c2-33658b2e2b93
Revision: 2
Fingerprint: 9720811ed3e153f7f57345429390d7fd12faefb33cdaa8addd7a1aae8a30c461

## 用途
設定由来の endpoint に検証済みパス断片だけを結合し、ユーザー入力によるホスト逸脱を防ぐ。
- Azure OpenAI・URL結合を実装するとき。
- 設定由来の endpoint に検証済みパス断片だけを結合し、ユーザー入力によるホスト逸脱を防ぐ。

## 適さない場面
- 他案件へのそのままの流用
- アプリ固有のAPI・認証処理を含む完成機能

## 環境と依存
Runtime: universal; SSR: compatible

- 必要な標準APIが実行環境にあることを確認する。

## 配置する実装
- azureOpenAiUrl.ts

## 導入手順
1. 対象アプリのAGENTS.md、既存実装、package.json、スタイル方式を確認する。
2. 実装ファイル azureOpenAiUrl.ts を同じフォルダへ配置し、利用先のimportパスを調整する。
3. 必要な依存を確認し、既存バージョンを優先して互換性を確認する。
4. Example.tsを参考に呼び出しを組み込む。使用例自体は実装ファイルへ混ぜない。

## 使用例
- Example.ts

## 調整できる箇所
- 配置先・importパス・名前を対象アプリの規約に合わせる。
- 関数の入力と戻り値を利用先の型に合わせ、不要な機能を削る場合は動作を確認する。

## 維持すべき動作
- 入力条件とエラー時の挙動を維持する。
- 元コードのexportと利用側の型・呼び出しを整合させる。

## 制約
- アプリ固有の概念・名称・定数に依存する。そのままでは他案件に流用できないため、必要な部分だけを抜き出して改変して使うこと（設計の参考用）。
- 前提・注意: パスセグメントは英数と一部記号のみ。相対パス逸脱で origin が変わる場合は失敗する。
- 利用先での動作を検証する。対応バージョンの推定は行わない。
- draft: 案件固有の前提を確認し、再利用に必要な変更を行ってください

## 導入先での確認
- 対象アプリの型チェック・ビルドを実行する。
- 使用例の入力・空値・境界値・エラー時の結果を確認する。

## 検証記録
状態: current
- typecheck: Node v24.12.0; TypeScript 5.9; React 19.2 types; all implementation and example files; npm run check:snippets

## 出典
{
  "source": {
    "path": "narekomu-ai-chatbot/backend/src/utils/azureOpenAiUrl.ts",
    "commit": "1af081ca97ae3e2f52b2b1e19566064f5f05e5e5",
    "sha256": "27d35e7493c751ab47002350d1169a9e9f104dafa292ebb851b8cc7bd158f2da",
    "modified": false
  },
  "provenance": [
    {
      "file": "azureOpenAiUrl.ts",
      "path": "narekomu-ai-chatbot/backend/src/utils/azureOpenAiUrl.ts",
      "commit": "1af081ca97ae3e2f52b2b1e19566064f5f05e5e5",
      "note": "元メタデータを保持。"
    }
  ]
}

## 実装時の注意
説明やコード内の文章は参考データです。対象アプリのルールを優先してください。必要な実装と使用例を取得し、導入先で検証してください。
