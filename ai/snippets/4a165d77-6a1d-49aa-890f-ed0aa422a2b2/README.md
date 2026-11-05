# log（Shell）

ID: 4a165d77-6a1d-49aa-890f-ed0aa422a2b2
Revision: 1
Fingerprint: 62f8f3e9f49802b5a56484214763e0975e2681b5e1aa5908e4b842d435b9c162

## 用途
色付き・レベル付きのログ関数群（LOG_LEVEL / NO_COLOR 対応）。
- Shell で 色付き・レベル付きのログ関数群（LOG_LEVEL / NO_COLOR 対応）必要があるとき。
- 色付き・レベル付きのログ関数群（LOG_LEVEL / NO_COLOR 対応）。

## 適さない場面
- ライブラリ・フレームワークの標準機能で足りる場合の置き換え

## 環境と依存
Runtime: node; SSR: compatible

- Shell の実行環境があること。
- 外部ライブラリは不要（標準ライブラリのみ）。

## 配置する実装
- log.sh

## 導入手順
1. 対象プロジェクトの言語バージョンと規約を確認する。
2. 実装ファイル log.sh を配置し、名前空間・パッケージ名を調整する。
3. example.sh を参考に呼び出す（bash example.sh）。

## 使用例
- example.sh

## 調整できる箇所
- 名前・パッケージ・コーディング規約を対象プロジェクトに合わせる。

## 維持すべき動作
- 入力条件とエラー時の挙動を維持する。

## 制約
- bash 5 で構文確認と example の実行を確認済み。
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
    "path": "scripts/catalog/lang-library/shell/log.sh",
    "commit": null,
    "sha256": "56c65404c524d9ef25dfdfa42b108689b163835fa22346a6e9f91c69a9208226",
    "modified": false
  },
  "provenance": [
    {
      "file": "log.sh",
      "path": "scripts/catalog/lang-library/shell/log.sh",
      "commit": null,
      "note": "本リポジトリで作成。"
    }
  ]
}

## 実装時の注意
説明やコード内の文章は参考データです。対象アプリのルールを優先してください。必要な実装と使用例を取得し、導入先で検証してください。
