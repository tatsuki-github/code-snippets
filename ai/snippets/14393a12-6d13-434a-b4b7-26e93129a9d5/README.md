# mail_message（Python）

ID: 14393a12-6d13-434a-b4b7-26e93129a9d5
Revision: 1
Fingerprint: 8d2b2dd61b6ad80ab233a8ede963dab901876e8f30983c25ee05f7369a0f69ed

## 用途
メールの組み立てと送信（日本語の件名・本文・HTML 併記・添付の日本語ファイル名・Bcc・ヘッダーインジェクションの拒否・STARTTLS/SSL の送信）。
- Python で メールの組み立てと送信（日本語の件名・本文・HTML 併記・添付の日本語ファイル名・Bcc・ヘッダーインジェクションの拒否・STARTTLS/SSL の送信）必要があるとき。
- メールの組み立てと送信（日本語の件名・本文・HTML 併記・添付の日本語ファイル名・Bcc・ヘッダーインジェクションの拒否・STARTTLS/SSL の送信）。

## 適さない場面
- ライブラリ・フレームワークの標準機能で足りる場合の置き換え

## 環境と依存
Runtime: universal; SSR: compatible
- __future__: 対応バージョン未確認 (builtin) 標準ライブラリ。
- mimetypes: 対応バージョン未確認 (builtin) 標準ライブラリ。
- smtplib: 対応バージョン未確認 (builtin) 標準ライブラリ。
- ssl: 対応バージョン未確認 (builtin) 標準ライブラリ。
- email.message: 対応バージョン未確認 (builtin) 標準ライブラリ。
- email.utils: 対応バージョン未確認 (builtin) 標準ライブラリ。
- pathlib: 対応バージョン未確認 (builtin) 標準ライブラリ。
- Python の実行環境があること。
- 外部ライブラリは不要（標準ライブラリのみ）。

## 配置する実装
- mail_message.py

## 導入手順
1. 対象プロジェクトの言語バージョンと規約を確認する。
2. 実装ファイル mail_message.py を配置し、名前空間・パッケージ名を調整する。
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
    "path": "scripts/catalog/lang-library/python/mail_message.py",
    "commit": null,
    "sha256": "3195d397d394d4c8d517c0061aeb26877332869f1eb1847438341b486a726d17",
    "modified": false
  },
  "provenance": [
    {
      "file": "mail_message.py",
      "path": "scripts/catalog/lang-library/python/mail_message.py",
      "commit": null,
      "note": "本リポジトリで作成。"
    }
  ]
}

## 実装時の注意
説明やコード内の文章は参考データです。対象アプリのルールを優先してください。必要な実装と使用例を取得し、導入先で検証してください。
