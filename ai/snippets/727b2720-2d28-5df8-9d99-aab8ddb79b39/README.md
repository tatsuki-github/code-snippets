# ファイルサイズ表示とテキスト結合

ID: 727b2720-2d28-5df8-9d99-aab8ddb79b39
Revision: 3
Fingerprint: ae314ca2ecf8722284fe3798bf9e8738ef2c8309780cba8c7da3eebdb5a1b823

## 用途
ファイルサイズ表示、名前付きテキスト結合、スライドXMLの簡易抽出。
- ファイルサイズ・テキスト結合を実装するとき。
- ファイルサイズ表示、名前付きテキスト結合、スライドXMLの簡易抽出。

## 適さない場面
- アプリ固有のAPI・認証処理を含む完成機能

## 環境と依存
Runtime: universal; SSR: compatible

- 必要な標準APIが実行環境にあることを確認する。

## 配置する実装
- file-utils.ts

## 導入手順
1. 対象アプリのAGENTS.md、既存実装、package.json、スタイル方式を確認する。
2. 実装ファイル file-utils.ts を同じフォルダへ配置し、利用先のimportパスを調整する。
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
- 前提・注意: formatFileSizeは0以上・1TB未満のバイト数向け。XML抽出は正規表現による簡易処理。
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
    "path": "narekomu-ai-chatbot/frontend/src/utils/file-utils.ts",
    "commit": "646e4b861f4e148f625421dd692d96ed12aba9cb",
    "sha256": "5df66f956f52dcd3a31b3483cd999b323e60c4c63a0b9c2c1c18c19ef28c42da",
    "modified": false
  },
  "provenance": [
    {
      "file": "file-utils.ts",
      "path": "narekomu-ai-chatbot/frontend/src/utils/file-utils.ts",
      "commit": "646e4b861f4e148f625421dd692d96ed12aba9cb",
      "note": "元メタデータを保持。"
    }
  ]
}

## 実装時の注意
説明やコード内の文章は参考データです。対象アプリのルールを優先してください。必要な実装と使用例を取得し、導入先で検証してください。
