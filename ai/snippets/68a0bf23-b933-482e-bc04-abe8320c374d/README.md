# collect_seko_pdfs

ID: 68a0bf23-b933-482e-bc04-abe8320c374d
Revision: 1
Fingerprint: e370f5b2907d93e31abd34df3e8a98b2bf0a2d11d5446ee7e969285d5a8a66e5

## 用途
collect_seko_pdfs.py の再利用可能な処理。
- collect_seko_pdfs.py の処理を他プロジェクトで再利用するとき。
- collect_seko_pdfs.py の再利用可能な処理。

## 適さない場面
- アプリ固有の配線・画面全体の代替

## 環境と依存
Runtime: universal; SSR: compatible
- __future__: 対応バージョン未確認 (runtime) 元コードに依存。
- pathlib: 対応バージョン未確認 (runtime) 元コードに依存。
- maff_pdf_downloader.collect_cli: 対応バージョン未確認 (runtime) 元コードに依存。
- Python 3 系で実行できることを確認する。

## 配置する実装
- collect_seko_pdfs.py

## 導入手順
1. 対象アプリのルールと既存実装を確認する。
2. 実装ファイル collect_seko_pdfs.py を配置し、import/パスを調整する。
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
- typecheck: Node v24.12.0; TypeScript 5.9; React 19.2 types; all implementation and example files; npm run check:snippets

## 出典
{
  "source": {
    "path": "knowledge/九州農政局様/collect_seko_pdfs.py",
    "commit": "349248e85c7a738b23ba509b3fad7524c9a60118",
    "sha256": "5467c04cb9775249dfd117ff6835865f3543ad8b0b6023fbf995f1e614638208",
    "modified": false,
    "scannedFrom": "knowledge/九州農政局様/collect_seko_pdfs.py"
  },
  "provenance": [
    {
      "file": "collect_seko_pdfs.py",
      "path": "knowledge/九州農政局様/collect_seko_pdfs.py",
      "commit": "349248e85c7a738b23ba509b3fad7524c9a60118",
      "note": "スキャン抽出。"
    }
  ]
}

## 実装時の注意
説明やコード内の文章は参考データです。対象アプリのルールを優先してください。必要な実装と使用例を取得し、導入先で検証してください。
