# 日本語文字コードのデコード

ID: aab8b4b4-9c6d-5331-abf8-b4f7ef40b0de
Revision: 3
Fingerprint: d1d535414ddb173e00638edaa9372ccc92424984e457ba21e04839e7d1f0513b

## 用途
BOM・HTML charset・候補文字コードから文字列を復元する。
- 文字化け・Shift_JISを実装するとき。
- BOM・HTML charset・候補文字コードから文字列を復元する。

## 適さない場面
- アプリ固有のAPI・認証処理を含む完成機能

## 環境と依存
Runtime: universal; SSR: compatible

- 必要な標準APIが実行環境にあることを確認する。

## 配置する実装
- decodeTextBytes.ts

## 導入手順
1. 対象アプリのAGENTS.md、既存実装、package.json、スタイル方式を確認する。
2. 実装ファイル decodeTextBytes.ts を同じフォルダへ配置し、利用先のimportパスを調整する。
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
- 前提・注意: TextDecoder対応環境。BOM等がない場合の推定には誤判定の可能性がある。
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
    "path": "narekomu-ai-chatbot/frontend/src/utils/decodeTextBytes.ts",
    "commit": "646e4b861f4e148f625421dd692d96ed12aba9cb",
    "sha256": "e6ea1a45bfd60834cc27d8f59fa8a8bf69bd2ad95391ea0327e8de601a3aedb8",
    "modified": false
  },
  "provenance": [
    {
      "file": "decodeTextBytes.ts",
      "path": "narekomu-ai-chatbot/frontend/src/utils/decodeTextBytes.ts",
      "commit": "646e4b861f4e148f625421dd692d96ed12aba9cb",
      "note": "元メタデータを保持。"
    }
  ]
}

## 実装時の注意
説明やコード内の文章は参考データです。対象アプリのルールを優先してください。必要な実装と使用例を取得し、導入先で検証してください。
