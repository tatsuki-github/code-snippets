# Entraパスワードポリシー判定

ID: 66b213b8-7d5d-438d-af1e-e00d0e9bd44a
Revision: 2
Fingerprint: f6860bb30982885bbfaf3d16bf37fe951995a6f86415417c8f718a1a32489e7a

## 用途
Entra 準拠の複雑さ検証と、パスワード関連エラーを日本語メッセージへ写像する。
- パスワード強度・Entraを実装するとき。
- Entra 準拠の複雑さ検証と、パスワード関連エラーを日本語メッセージへ写像する。

## 適さない場面
- 他案件へのそのままの流用
- アプリ固有のAPI・認証処理を含む完成機能

## 環境と依存
Runtime: universal; SSR: compatible

- 必要な標準APIが実行環境にあることを確認する。

## 配置する実装
- passwordPolicy.ts

## 導入手順
1. 対象アプリのAGENTS.md、既存実装、package.json、スタイル方式を確認する。
2. 実装ファイル passwordPolicy.ts を同じフォルダへ配置し、利用先のimportパスを調整する。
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
- 前提・注意: 禁止パスワードリスト自体は再現しない。AADSTS / suberror を優先して解釈する。
- 利用先での動作を検証する。対応バージョンの推定は行わない。
- draft: 案件固有の前提を確認し、再利用に必要な変更を行ってください

## 導入先での確認
- 対象アプリの型チェック・ビルドを実行する。
- 使用例の入力・空値・境界値・エラー時の結果を確認する。

## 検証記録
状態: current
- typecheck: Node v22.23.4; TypeScript 5.9; React 19.2 types; all implementation and example files; npm run check:snippets

## 出典
{
  "source": {
    "path": "narekomu-ai-auth/backend/src/utils/passwordPolicy.ts",
    "commit": "9434a46f6f6b1c69b6d5ce6587f9085d906d5127",
    "sha256": "980903297bf007edf5fc457ca8537e5fe16fc544599476871f51ddfab7edd2c4",
    "modified": false
  },
  "provenance": [
    {
      "file": "passwordPolicy.ts",
      "path": "narekomu-ai-auth/backend/src/utils/passwordPolicy.ts",
      "commit": "9434a46f6f6b1c69b6d5ce6587f9085d906d5127",
      "note": "元メタデータを保持。"
    }
  ]
}

## 実装時の注意
説明やコード内の文章は参考データです。対象アプリのルールを優先してください。必要な実装と使用例を取得し、導入先で検証してください。
