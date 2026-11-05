# token_bucket（Python）

ID: 70c2aed9-0f8a-437d-8406-6a66b15e035e
Revision: 1
Fingerprint: facf8546166804582028a06cae956ad8df79861c79d97bbae9504dd86a7a4a5a

## 用途
スレッドセーフなトークンバケット方式のレートリミッター。
- Python で スレッドセーフなトークンバケット方式のレートリミッター必要があるとき。
- スレッドセーフなトークンバケット方式のレートリミッター。

## 適さない場面
- ライブラリ・フレームワークの標準機能で足りる場合の置き換え

## 環境と依存
Runtime: universal; SSR: compatible
- threading: 対応バージョン未確認 (builtin) 標準ライブラリ。
- time: 対応バージョン未確認 (builtin) 標準ライブラリ。
- typing: 対応バージョン未確認 (builtin) 標準ライブラリ。
- Python の実行環境があること。
- 外部ライブラリは不要（標準ライブラリのみ）。

## 配置する実装
- token_bucket.py

## 導入手順
1. 対象プロジェクトの言語バージョンと規約を確認する。
2. 実装ファイル token_bucket.py を配置し、名前空間・パッケージ名を調整する。
3. example.py を参考に呼び出す（python3 example.py）。

## 使用例
- example.py

## 調整できる箇所
- 名前・パッケージ・コーディング規約を対象プロジェクトに合わせる。

## 維持すべき動作
- 入力条件とエラー時の挙動を維持する。

## 制約
- Python 3.13 で example を実行して確認済み。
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
    "path": "scripts/catalog/lang-library/python/token_bucket.py",
    "commit": null,
    "sha256": "ea39335885b612f842b5b4d750facb3c0c99e7293f9f6437378fef00d94e85ea",
    "modified": false
  },
  "provenance": [
    {
      "file": "token_bucket.py",
      "path": "scripts/catalog/lang-library/python/token_bucket.py",
      "commit": null,
      "note": "本リポジトリで作成。"
    }
  ]
}

## 実装時の注意
説明やコード内の文章は参考データです。対象アプリのルールを優先してください。必要な実装と使用例を取得し、導入先で検証してください。
