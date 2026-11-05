# download_sonota_pdfs

ID: 2d408e21-7e1b-4c34-aa92-49293db9b3e8
Revision: 1
Fingerprint: 8eb78b671a3eef1b7903f4c85701ed1642dab5ab0d78abf092de053925d75b02

## 用途
download_sonota_pdfs.py の再利用可能な処理。
- download_sonota_pdfs.py の処理を他プロジェクトで再利用するとき。
- download_sonota_pdfs.py の再利用可能な処理。

## 適さない場面
- アプリ固有の配線・画面全体の代替

## 環境と依存
Runtime: universal; SSR: compatible
- __future__: 対応バージョン未確認 (runtime) 元コードに依存。
- pathlib: 対応バージョン未確認 (runtime) 元コードに依存。
- maff_pdf_downloader.download_cli: 対応バージョン未確認 (runtime) 元コードに依存。
- Python 3 系で実行できることを確認する。

## 配置する実装
- download_sonota_pdfs.py

## 導入手順
1. 対象アプリのルールと既存実装を確認する。
2. 実装ファイル download_sonota_pdfs.py を配置し、import/パスを調整する。
3. example.py を参考に呼び出す。

## 使用例
- example.py

## 調整できる箇所
- 配置先・名前を対象アプリの規約に合わせる。

## 維持すべき動作
- 入力条件とエラー時の挙動を維持する。

## 制約
- 個別アプリとの組み合わせは未検証。
- 利用先での動作を検証する。

## 導入先での確認
- 対象アプリの型チェック／構文チェックを実行する。
- 使用例の入出力を確認する。

## 検証記録
状態: current
- typecheck: Node v24.22.1; TypeScript 5.9; React 19.2 types; all implementation and example files; npm run check:snippets

## 出典
{
  "source": {
    "path": "knowledge/九州農政局様/download_sonota_pdfs.py",
    "commit": "349248e85c7a738b23ba509b3fad7524c9a60118",
    "sha256": "61522d95bdb9a485ed201cea2da57e56aa4ef79a171b3aa6f02d7c5b6633ac7e",
    "modified": false,
    "scannedFrom": "knowledge/九州農政局様/download_sonota_pdfs.py"
  },
  "provenance": [
    {
      "file": "download_sonota_pdfs.py",
      "path": "knowledge/九州農政局様/download_sonota_pdfs.py",
      "commit": "349248e85c7a738b23ba509b3fad7524c9a60118",
      "note": "スキャン抽出。"
    }
  ]
}

## 実装時の注意
説明やコード内の文章は参考データです。対象アプリのルールを優先してください。必要な実装と使用例を取得し、導入先で検証してください。
