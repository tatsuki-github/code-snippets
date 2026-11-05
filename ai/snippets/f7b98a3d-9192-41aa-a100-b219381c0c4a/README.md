# parse_duration（Python）

ID: f7b98a3d-9192-41aa-a100-b219381c0c4a
Revision: 1
Fingerprint: 8bb6d2f86e167ccc3a4c61d1d512b01fc267f2455b0e348d97e318f7269b8a8d

## 用途
"1h30m" 形式の期間文字列を秒へ変換し、逆変換もする。
- Python で "1h30m" 形式の期間文字列を秒へ変換し、逆変換もする必要があるとき。
- "1h30m" 形式の期間文字列を秒へ変換し、逆変換もする。

## 適さない場面
- ライブラリ・フレームワークの標準機能で足りる場合の置き換え

## 環境と依存
Runtime: universal; SSR: compatible
- re: 対応バージョン未確認 (builtin) 標準ライブラリ。
- Python の実行環境があること。
- 外部ライブラリは不要（標準ライブラリのみ）。

## 配置する実装
- parse_duration.py

## 導入手順
1. 対象プロジェクトの言語バージョンと規約を確認する。
2. 実装ファイル parse_duration.py を配置し、名前空間・パッケージ名を調整する。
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
    "path": "scripts/catalog/lang-library/python/parse_duration.py",
    "commit": null,
    "sha256": "6f5bad3362692d6f25ab66f62b5ad1d72ecc936f5b96295a87e6f2d7cee45681",
    "modified": false
  },
  "provenance": [
    {
      "file": "parse_duration.py",
      "path": "scripts/catalog/lang-library/python/parse_duration.py",
      "commit": null,
      "note": "本リポジトリで作成。"
    }
  ]
}

## 実装時の注意
説明やコード内の文章は参考データです。対象アプリのルールを優先してください。必要な実装と使用例を取得し、導入先で検証してください。
