# 粗利率の正規化と販売価格計算

ID: f85746e9-1199-4a6e-bd6b-4e9142f23b1c
Revision: 2
Fingerprint: 044d6d6d08919a7d3c57d5ff971b4f0eb13e3e3eaefd51e47f7b83a964e0fe66

## 用途
粗利率（%）を 0〜100 に正規化し、原価USDへ粗利を上乗せした販売価格を計算する。
- 粗利・販売価格を実装するとき。
- 粗利率（%）を 0〜100 に正規化し、原価USDへ粗利を上乗せした販売価格を計算する。

## 適さない場面
- アプリ固有のAPI・認証処理を含む完成機能

## 環境と依存
Runtime: universal; SSR: compatible

- 必要な標準APIが実行環境にあることを確認する。

## 配置する実装
- grossProfitMarginMath.ts

## 導入手順
1. 対象アプリのAGENTS.md、既存実装、package.json、スタイル方式を確認する。
2. 実装ファイル grossProfitMarginMath.ts を同じフォルダへ配置し、利用先のimportパスを調整する。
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
- 前提・注意: ワークスペース取得やキャッシュは含まない。純計算のみ。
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
    "path": "narekomu-ai-chatbot/backend/src/utils/grossProfitMargin.ts",
    "commit": "1af081ca97ae3e2f52b2b1e19566064f5f05e5e5",
    "sha256": "1279a55c235cff3d932d1b1ef4b52999e8cdaebce6e2139d3e72355e845464d5",
    "modified": true,
    "extractedFile": "grossProfitMarginMath.ts"
  },
  "provenance": [
    {
      "file": "grossProfitMarginMath.ts",
      "path": "narekomu-ai-chatbot/backend/src/utils/grossProfitMargin.ts",
      "commit": "1af081ca97ae3e2f52b2b1e19566064f5f05e5e5",
      "note": "Cosmos取得・キャッシュを除き、normalizeMarginPct と applyGrossProfitMarginUsd のみ抽出。"
    }
  ]
}

## 実装時の注意
説明やコード内の文章は参考データです。対象アプリのルールを優先してください。必要な実装と使用例を取得し、導入先で検証してください。
