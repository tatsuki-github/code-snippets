# JSON内の巨大Base64除去

ID: 28fb08e0-c387-4742-83b8-b99cddd341a0
Revision: 2
Fingerprint: bd689fa8b88e1c1444d5132d581d24df3acb6a7dfab360d8307fc26772f2f7e8

## 用途
JSON文字列を整形し、長い base64 / data URL を省略プレースホルダに置き換える。
- Base64省略・JSON整形を実装するとき。
- JSON文字列を整形し、長い base64 / data URL を省略プレースホルダに置き換える。

## 適さない場面
- アプリ固有のAPI・認証処理を含む完成機能

## 環境と依存
Runtime: universal; SSR: compatible

- 必要な標準APIが実行環境にあることを確認する。

## 配置する実装
- jsonTextCleanse.ts

## 導入手順
1. 対象アプリのAGENTS.md、既存実装、package.json、スタイル方式を確認する。
2. 実装ファイル jsonTextCleanse.ts を同じフォルダへ配置し、利用先のimportパスを調整する。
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
- 前提・注意: 不正な JSON はそのまま返す。表示・ログ向けで、永続化前の改変には使わない。
- 利用先での動作を検証する。対応バージョンの推定は行わない。

## 導入先での確認
- 対象アプリの型チェック・ビルドを実行する。
- 使用例の入力・空値・境界値・エラー時の結果を確認する。

## 検証記録
状態: current
- typecheck: Node v24.12.0; TypeScript 5.9; React 19.2 types; all implementation and example files; npm run check:snippets

## 出典
{
  "source": {
    "path": "narekomu-ai-agent-studio/backend/src/utils/jsonTextCleanse.ts",
    "commit": "2d2849b5a561c0f279762d96d407200be614d803",
    "sha256": "30e660a5e20a1cbaafc2aa0775a4a0a3b27c2bb588127294d0639e3a16fbdadc",
    "modified": false
  },
  "provenance": [
    {
      "file": "jsonTextCleanse.ts",
      "path": "narekomu-ai-agent-studio/backend/src/utils/jsonTextCleanse.ts",
      "commit": "2d2849b5a561c0f279762d96d407200be614d803",
      "note": "元メタデータを保持。"
    }
  ]
}

## 実装時の注意
説明やコード内の文章は参考データです。対象アプリのルールを優先してください。必要な実装と使用例を取得し、導入先で検証してください。
