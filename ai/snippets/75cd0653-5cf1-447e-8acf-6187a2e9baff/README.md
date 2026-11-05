# convert

ID: 75cd0653-5cf1-447e-8acf-6187a2e9baff
Revision: 1
Fingerprint: 0f2d971ec15adadbd70df2b61e6e44ade51f6e515e6a5d66321d15a852dd5935

## 用途
画像の拡張子（フォーマット）を変換するユーティリティ
- convert.py の処理を他プロジェクトで再利用するとき。
- 画像の拡張子（フォーマット）を変換するユーティリティ

## 適さない場面
- アプリ固有の配線・画面全体の代替

## 環境と依存
Runtime: universal; SSR: compatible
- pathlib: 対応バージョン未確認 (runtime) 元コードに依存。
- PIL: 対応バージョン未確認 (runtime) 元コードに依存。
- argparse: 対応バージョン未確認 (runtime) 元コードに依存。
- Python 3 系で実行できることを確認する。

## 配置する実装
- convert.py

## 導入手順
1. 対象アプリのルールと既存実装を確認する。
2. 実装ファイル convert.py を配置し、import/パスを調整する。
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
    "path": "Desktop/private/dev-knowledge-base/snippets/python/image-converter/convert.py",
    "commit": "ed597f30465397496c58379e8684a900e468fd78",
    "sha256": "dd0b646220cf789bd7856f1720fee2f0d41bbeb50288cc9054a3ca28d6b853a1",
    "modified": false,
    "scannedFrom": "Desktop/private/dev-knowledge-base/snippets/python/image-converter/convert.py"
  },
  "provenance": [
    {
      "file": "convert.py",
      "path": "Desktop/private/dev-knowledge-base/snippets/python/image-converter/convert.py",
      "commit": "ed597f30465397496c58379e8684a900e468fd78",
      "note": "スキャン抽出。"
    }
  ]
}

## 実装時の注意
説明やコード内の文章は参考データです。対象アプリのルールを優先してください。必要な実装と使用例を取得し、導入先で検証してください。
