# safe_zip（Python）

ID: 5ecb08a9-0c7c-47e4-aeab-d0189712b8e4
Revision: 1
Fingerprint: 30eae3506aa24e7f2ffb95f9045b403c0615f11832f6d486deac904858693f96

## 用途
ZIP の安全な展開（zip slip・絶対パス・シンボリックリンク・zip 爆弾の拒否、検査が通るまで何も書かない、Windows 製 ZIP の cp932 の名前の補正）。標準ライブラリのみ。
- Python で ZIP の安全な展開（zip slip・絶対パス・シンボリックリンク・zip 爆弾の拒否、検査が通るまで何も書かない、Windows 製 ZIP の cp932 の名前の補正）。標準ライブラリのみ必要があるとき。
- ZIP の安全な展開（zip slip・絶対パス・シンボリックリンク・zip 爆弾の拒否、検査が通るまで何も書かない、Windows 製 ZIP の cp932 の名前の補正）。標準ライブラリのみ。

## 適さない場面
- ライブラリ・フレームワークの標準機能で足りる場合の置き換え

## 環境と依存
Runtime: universal; SSR: compatible
- __future__: 対応バージョン未確認 (builtin) 標準ライブラリ。
- os: 対応バージョン未確認 (builtin) 標準ライブラリ。
- stat: 対応バージョン未確認 (builtin) 標準ライブラリ。
- zipfile: 対応バージョン未確認 (builtin) 標準ライブラリ。
- pathlib: 対応バージョン未確認 (builtin) 標準ライブラリ。
- Python の実行環境があること。
- 外部ライブラリは不要（標準ライブラリのみ）。

## 配置する実装
- safe_zip.py

## 導入手順
1. 対象プロジェクトの言語バージョンと規約を確認する。
2. 実装ファイル safe_zip.py を配置し、名前空間・パッケージ名を調整する。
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
    "path": "scripts/catalog/lang-library/python/safe_zip.py",
    "commit": null,
    "sha256": "9aeb1d702663b400f05b84cba787159930edf71d17c2dea0660dcaad09f35c49",
    "modified": false
  },
  "provenance": [
    {
      "file": "safe_zip.py",
      "path": "scripts/catalog/lang-library/python/safe_zip.py",
      "commit": null,
      "note": "本リポジトリで作成。"
    }
  ]
}

## 実装時の注意
説明やコード内の文章は参考データです。対象アプリのルールを優先してください。必要な実装と使用例を取得し、導入先で検証してください。
