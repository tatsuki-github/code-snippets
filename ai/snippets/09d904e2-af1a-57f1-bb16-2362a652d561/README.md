# multipart日本語ファイル名の復元

ID: 09d904e2-af1a-57f1-bb16-2362a652d561
Revision: 3
Fingerprint: 00a182a525d736018441f97d66b0126275363213f016723a49f11c8b794d5b4d

## 用途
latin1経由で文字化けしたUTF-8ファイル名を復元する。
- 日本語ファイル名・アップロードを実装するとき。
- latin1経由で文字化けしたUTF-8ファイル名を復元する。

## 適さない場面
- ブラウザへ直接配布する用途

## 環境と依存
Runtime: node; SSR: compatible

- Node.js環境で使用する。

## 配置する実装
- decodeMultipartFilename.ts

## 導入手順
1. 対象アプリのAGENTS.md、既存実装、package.json、スタイル方式を確認する。
2. 実装ファイル decodeMultipartFilename.ts を同じフォルダへ配置し、利用先のimportパスを調整する。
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
- 前提・注意: Node.js専用。multipartのlatin1誤読に限定した補正。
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
    "path": "narekomu-ai-admin/backend/src/utils/decodeMultipartFilename.ts",
    "commit": "8cce2879d294d13220fd7cfa7badf4ef7342de5f",
    "sha256": "40d9c56d12ee0f61802615c22ca494e9f5ded0d77969d6336f165d2aad1acdbb",
    "modified": false
  },
  "provenance": [
    {
      "file": "decodeMultipartFilename.ts",
      "path": "narekomu-ai-admin/backend/src/utils/decodeMultipartFilename.ts",
      "commit": "8cce2879d294d13220fd7cfa7badf4ef7342de5f",
      "note": "元メタデータを保持。"
    }
  ]
}

## 実装時の注意
説明やコード内の文章は参考データです。対象アプリのルールを優先してください。必要な実装と使用例を取得し、導入先で検証してください。
