# CSVの数値セル解析

ID: 0581d940-0523-5bc3-84a4-0f46728b40d6
Revision: 3
Fingerprint: 5e8ece5cfe536870a4602e5300771701d8d42704dc9b1b2cc325ff92793d652a

## 用途
クォートを除去してparseFloatで数値変換する。
- 数値変換・CSVセルを実装するとき。
- クォートを除去してparseFloatで数値変換する。

## 適さない場面
- アプリ固有のAPI・認証処理を含む完成機能

## 環境と依存
Runtime: universal; SSR: compatible

- 必要な標準APIが実行環境にあることを確認する。

## 配置する実装
- csvNumeric.ts

## 導入手順
1. 対象アプリのAGENTS.md、既存実装、package.json、スタイル方式を確認する。
2. 実装ファイル csvNumeric.ts を同じフォルダへ配置し、利用先のimportパスを調整する。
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
- 前提・注意: カンマ区切り数値には非対応。数値に続く文字列はparseFloatの規則で処理する。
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
    "path": "narekomu-ai-admin/backend/src/utils/csvNumeric.ts",
    "commit": "8cce2879d294d13220fd7cfa7badf4ef7342de5f",
    "sha256": "dfe1aad8672b17c8244afa2aa6298fc4d519254ec645964e420a812e9b4d2632",
    "modified": false
  },
  "provenance": [
    {
      "file": "csvNumeric.ts",
      "path": "narekomu-ai-admin/backend/src/utils/csvNumeric.ts",
      "commit": "8cce2879d294d13220fd7cfa7badf4ef7342de5f",
      "note": "元メタデータを保持。"
    }
  ]
}

## 実装時の注意
説明やコード内の文章は参考データです。対象アプリのルールを優先してください。必要な実装と使用例を取得し、導入先で検証してください。
