# slugify（PHP）

ID: 5f182aba-6b39-4e67-b57f-fd0f8b6aa5ae
Revision: 1
Fingerprint: c7c464455c11eb2557e4f04ac46a8d8bfb42eccfdee6f10ada3b108bf347d7d6

## 用途
文字列を URL 向けスラッグへ変換する（intl があれば利用）。
- PHP で 文字列を URL 向けスラッグへ変換する（intl があれば利用）必要があるとき。
- 文字列を URL 向けスラッグへ変換する（intl があれば利用）。

## 適さない場面
- ライブラリ・フレームワークの標準機能で足りる場合の置き換え

## 環境と依存
Runtime: universal; SSR: compatible

- PHP の実行環境があること。
- 外部ライブラリは不要（標準ライブラリのみ）。

## 配置する実装
- slugify.php

## 導入手順
1. 対象プロジェクトの言語バージョンと規約を確認する。
2. 実装ファイル slugify.php を配置し、名前空間・パッケージ名を調整する。
3. example.php を参考に呼び出す（php example.php）。

## 使用例
- example.php

## 調整できる箇所
- 名前・パッケージ・コーディング規約を対象プロジェクトに合わせる。

## 維持すべき動作
- 入力条件とエラー時の挙動を維持する。

## 制約
- 未実行（PHP 未使用）。利用先で php -l と example を実行する。
- 個別アプリとの組み合わせは未検証。

## 導入先での確認
- 対象プロジェクトのビルド／構文チェックを実行する。
- 使用例の入出力を確認する。

## 検証記録
状態: current
- typecheck: Node v22.23.4; TypeScript 5.9; React 19.2 types; all implementation and example files; npm run check:snippets

## 出典
{
  "source": {
    "path": "scripts/catalog/lang-library/php/slugify.php",
    "commit": null,
    "sha256": "b3ffb8cdcd09761fbc54e1dc8c606190bd425dbefc3da543352636bdeb630bed",
    "modified": false
  },
  "provenance": [
    {
      "file": "slugify.php",
      "path": "scripts/catalog/lang-library/php/slugify.php",
      "commit": null,
      "note": "本リポジトリで作成。"
    }
  ]
}

## 実装時の注意
説明やコード内の文章は参考データです。対象アプリのルールを優先してください。必要な実装と使用例を取得し、導入先で検証してください。
