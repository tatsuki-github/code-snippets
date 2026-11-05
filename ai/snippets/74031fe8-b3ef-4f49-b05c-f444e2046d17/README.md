# filename_utils

ID: 74031fe8-b3ef-4f49-b05c-f444e2046d17
Revision: 1
Fingerprint: b4948972a9475a2e8665c786d6a3aa19dae2c3ecc7c1fd14577fc4bb87a6dab5

## 用途
リンクテキスト末尾の (PDF : 160KB) 等を除去する。
- filename_utils.py の処理を他プロジェクトで再利用するとき。
- リンクテキスト末尾の (PDF : 160KB) 等を除去する。

## 適さない場面
- アプリ固有の配線・画面全体の代替

## 環境と依存
Runtime: universal; SSR: compatible
- re: 対応バージョン未確認 (runtime) 元コードに依存。
- pathlib: 対応バージョン未確認 (runtime) 元コードに依存。
- Python 3 系で実行できることを確認する。

## 配置する実装
- filename_utils.py

## 導入手順
1. 対象アプリのルールと既存実装を確認する。
2. 実装ファイル filename_utils.py を配置し、import/パスを調整する。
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
    "path": "knowledge/九州農政局様/maff_pdf_downloader/filename_utils.py",
    "commit": "349248e85c7a738b23ba509b3fad7524c9a60118",
    "sha256": "7ff8474c6b84e3d2c773d4a71852d6df6dc2144f21d2d929bae28a0adb9ea0cf",
    "modified": false,
    "scannedFrom": "knowledge/九州農政局様/maff_pdf_downloader/filename_utils.py"
  },
  "provenance": [
    {
      "file": "filename_utils.py",
      "path": "knowledge/九州農政局様/maff_pdf_downloader/filename_utils.py",
      "commit": "349248e85c7a738b23ba509b3fad7524c9a60118",
      "note": "スキャン抽出。"
    }
  ]
}

## 実装時の注意
説明やコード内の文章は参考データです。対象アプリのルールを優先してください。必要な実装と使用例を取得し、導入先で検証してください。
