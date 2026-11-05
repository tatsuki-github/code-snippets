# BOM付きCSVバッファ

ID: e630ed61-b461-549b-9678-8dcdd7804627
Revision: 3
Fingerprint: db75b83304900cf7415563adddd4bc76ab09d4ce9e36736fbc07fdc65752ec14

## 用途
UTF-8 BOM付きBufferとバイト長を返す。
- CSVダウンロード・Excel文字化けを実装するとき。
- UTF-8 BOM付きBufferとバイト長を返す。

## 適さない場面
- ブラウザへ直接配布する用途

## 環境と依存
Runtime: node; SSR: compatible

- Node.js環境で使用する。

## 配置する実装
- bomBuffer.ts

## 導入手順
1. 対象アプリのAGENTS.md、既存実装、package.json、スタイル方式を確認する。
2. 実装ファイル bomBuffer.ts を同じフォルダへ配置し、利用先のimportパスを調整する。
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
- 前提・注意: Node.js専用。本文はBOMなしを渡す。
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
    "path": "narekomu-ai-admin/backend/src/utils/bomBuffer.ts",
    "commit": "8cce2879d294d13220fd7cfa7badf4ef7342de5f",
    "sha256": "e043918292f3fcd8a6dc7a37f8aaedf837db1c4b4c190e7ec5fcfd96dac4f42b",
    "modified": false
  },
  "provenance": [
    {
      "file": "bomBuffer.ts",
      "path": "narekomu-ai-admin/backend/src/utils/bomBuffer.ts",
      "commit": "8cce2879d294d13220fd7cfa7badf4ef7342de5f",
      "note": "元メタデータを保持。"
    }
  ]
}

## 実装時の注意
説明やコード内の文章は参考データです。対象アプリのルールを優先してください。必要な実装と使用例を取得し、導入先で検証してください。
