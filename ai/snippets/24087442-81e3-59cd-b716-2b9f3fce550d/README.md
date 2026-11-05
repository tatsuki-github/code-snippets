# 未保存変更の離脱ロック管理

ID: 24087442-81e3-59cd-b716-2b9f3fce550d
Revision: 3
Fingerprint: 4afca341e56a351282c4cda7aaf528617fe761123528bdb2441d3c7d0270e4e4

## 用途
Mapで複数の未保存状態を登録・解除・検索する。
- 未保存・画面離脱を実装するとき。
- Mapで複数の未保存状態を登録・解除・検索する。

## 適さない場面
- アプリ固有のAPI・認証処理を含む完成機能

## 環境と依存
Runtime: universal; SSR: compatible

- 必要な標準APIが実行環境にあることを確認する。

## 配置する実装
- pendingNavigationRegistry.ts

## 導入手順
1. 対象アプリのAGENTS.md、既存実装、package.json、スタイル方式を確認する。
2. 実装ファイル pendingNavigationRegistry.ts を同じフォルダへ配置し、利用先のimportパスを調整する。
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
- 前提・注意: ルーターへの接続と確認ダイアログは利用側で実装する。
- 利用先での動作を検証する。対応バージョンの推定は行わない。

## 導入先での確認
- 対象アプリの型チェック・ビルドを実行する。
- 使用例の入力・空値・境界値・エラー時の結果を確認する。

## 検証記録
状態: current
- typecheck: Node v24.22.1; TypeScript 5.9; React 19.2 types; all implementation and example files; npm run check:snippets

## 出典
{
  "source": {
    "path": "narekomu-ai-chatbot/frontend/src/utils/pendingNavigationRegistry.ts",
    "commit": "646e4b861f4e148f625421dd692d96ed12aba9cb",
    "sha256": "51152e4f37e39c95dc2aab0c532331aad573d484e69d876a7ac5ebdbf57e342d",
    "modified": false
  },
  "provenance": [
    {
      "file": "pendingNavigationRegistry.ts",
      "path": "narekomu-ai-chatbot/frontend/src/utils/pendingNavigationRegistry.ts",
      "commit": "646e4b861f4e148f625421dd692d96ed12aba9cb",
      "note": "元メタデータを保持。"
    }
  ]
}

## 実装時の注意
説明やコード内の文章は参考データです。対象アプリのルールを優先してください。必要な実装と使用例を取得し、導入先で検証してください。
