# retry（PHP）

ID: 4a80b8c2-0589-47b8-a714-5f3e6d09b09e
Revision: 1
Fingerprint: b4f22c79d6ecf0ff176643a0f6f99c2b6152eda4cd43227c25ec3851f4f56cda

## 用途
例外クラス指定と待機処理の差し替えに対応した再試行関数。
- PHP で 例外クラス指定と待機処理の差し替えに対応した再試行関数必要があるとき。
- 例外クラス指定と待機処理の差し替えに対応した再試行関数。

## 適さない場面
- ライブラリ・フレームワークの標準機能で足りる場合の置き換え

## 環境と依存
Runtime: universal; SSR: compatible

- PHP の実行環境があること。
- 外部ライブラリは不要（標準ライブラリのみ）。

## 配置する実装
- retry.php

## 導入手順
1. 対象プロジェクトの言語バージョンと規約を確認する。
2. 実装ファイル retry.php を配置し、名前空間・パッケージ名を調整する。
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
- typecheck: Node v24.12.0; TypeScript 5.9; React 19.2 types; all implementation and example files; npm run check:snippets

## 出典
{
  "source": {
    "path": "scripts/catalog/lang-library/php/retry.php",
    "commit": null,
    "sha256": "a727aaaa9f11681b581d07e5a90805e624bf89c313f9f8390df9aad3f1f1d5a3",
    "modified": false
  },
  "provenance": [
    {
      "file": "retry.php",
      "path": "scripts/catalog/lang-library/php/retry.php",
      "commit": null,
      "note": "本リポジトリで作成。"
    }
  ]
}

## 実装時の注意
説明やコード内の文章は参考データです。対象アプリのルールを優先してください。必要な実装と使用例を取得し、導入先で検証してください。
