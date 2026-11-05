# 税率と税込金額の計算

ID: 2eaf16c5-a02c-56ba-9f32-06733789f5da
Revision: 3
Fingerprint: 58d3ee880f199499d89a8df68fb5a70d8ba22a7c24de5c9023558df20f5746e0

## 用途
0.1と10のような税率表記を扱い、税額と合計を計算する。
- 消費税・税込計算を実装するとき。
- 0.1と10のような税率表記を扱い、税額と合計を計算する。

## 適さない場面
- アプリ固有のAPI・認証処理を含む完成機能

## 環境と依存
Runtime: universal; SSR: compatible

- 必要な標準APIが実行環境にあることを確認する。

## 配置する実装
- taxUtils.ts

## 導入手順
1. 対象アプリのAGENTS.md、既存実装、package.json、スタイル方式を確認する。
2. 実装ファイル taxUtils.ts を同じフォルダへ配置し、利用先のimportパスを調整する。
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
- 前提・注意: 金額の端数丸めは行わない。1は100%ではなく1%として扱う。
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
    "path": "narekomu-ai-admin/frontend/src/utils/taxUtils.ts",
    "commit": "8cce2879d294d13220fd7cfa7badf4ef7342de5f",
    "sha256": "c420d01525ec1f387147a7e605efef3cc2974e508f5189a7d2f69e836d56a800",
    "modified": false
  },
  "provenance": [
    {
      "file": "taxUtils.ts",
      "path": "narekomu-ai-admin/frontend/src/utils/taxUtils.ts",
      "commit": "8cce2879d294d13220fd7cfa7badf4ef7342de5f",
      "note": "元メタデータを保持。"
    }
  ]
}

## 実装時の注意
説明やコード内の文章は参考データです。対象アプリのルールを優先してください。必要な実装と使用例を取得し、導入先で検証してください。
