# detect_encoding（Python）

ID: c338727c-82fa-4564-8d5a-8c09788076be
Revision: 1
Fingerprint: 02c50b9cb66c2547e432ee0f06bfe7ee026f55003846cb8bb1a47379ba1b8b45

## 用途
日本語テキストの文字コード判定と読み込み（UTF-8・BOM・UTF-16・Shift_JIS(CP932)・EUC-JP・ISO-2022-JP）。かな・漢字が多く読めるほうを採り、読めないバイトがあっても落とさない。
- Python で 日本語テキストの文字コード判定と読み込み（UTF-8・BOM・UTF-16・Shift_JIS(CP932)・EUC-JP・ISO-2022-JP）。かな・漢字が多く読めるほうを採り、読めないバイトがあっても落とさない必要があるとき。
- 日本語テキストの文字コード判定と読み込み（UTF-8・BOM・UTF-16・Shift_JIS(CP932)・EUC-JP・ISO-2022-JP）。かな・漢字が多く読めるほうを採り、読めないバイトがあっても落とさない。

## 適さない場面
- ライブラリ・フレームワークの標準機能で足りる場合の置き換え

## 環境と依存
Runtime: universal; SSR: compatible
- __future__: 対応バージョン未確認 (builtin) 標準ライブラリ。
- codecs: 対応バージョン未確認 (builtin) 標準ライブラリ。
- os: 対応バージョン未確認 (builtin) 標準ライブラリ。
- Python の実行環境があること。
- 外部ライブラリは不要（標準ライブラリのみ）。

## 配置する実装
- detect_encoding.py

## 導入手順
1. 対象プロジェクトの言語バージョンと規約を確認する。
2. 実装ファイル detect_encoding.py を配置し、名前空間・パッケージ名を調整する。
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
    "path": "scripts/catalog/lang-library/python/detect_encoding.py",
    "commit": null,
    "sha256": "d984f960fa3fed17fd73c842280729d5e5755503e9fb5ec62218ceaf75bee952",
    "modified": false
  },
  "provenance": [
    {
      "file": "detect_encoding.py",
      "path": "scripts/catalog/lang-library/python/detect_encoding.py",
      "commit": null,
      "note": "本リポジトリで作成。"
    }
  ]
}

## 実装時の注意
説明やコード内の文章は参考データです。対象アプリのルールを優先してください。必要な実装と使用例を取得し、導入先で検証してください。
