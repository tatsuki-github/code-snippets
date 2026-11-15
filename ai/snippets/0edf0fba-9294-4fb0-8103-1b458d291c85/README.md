# Parquet ファイルの読み取り（フラットな表・snappy / gzip / brotli / zstd / lz4・辞書・DELTA・v1 / v2 ページ・行グループごとの読み取り・壊れたファイルへの耐性）

ID: 0edf0fba-9294-4fb0-8103-1b458d291c85
Revision: 1
Fingerprint: 4f83c82caa1288ace025510fa43ff4551db923a94ce2634e0f074bb788ed0031

## 用途
Parquet のフッター（Thrift compact）・スキーマ・行グループを解析し、行（オブジェクト）として 1 行ずつ返す。PLAIN・辞書（RLE_DICTIONARY）・RLE・DELTA_BINARY_PACKED・DELTA_LENGTH_BYTE_ARRAY・DELTA_BYTE_ARRAY・BYTE_STREAM_SPLIT の符号化、データページ v1 / v2、無圧縮・snappy・gzip・brotli・zstd・lz4_raw の圧縮、整数（符号なしを含む）・浮動小数点（NaN・inf・-0）・真偽・文字列・バイナリ・日付・タイムスタンプ（Date。INT96 も）・小数（文字列で正確に）・UUID に対応する。ファイルからはフッターと必要な列のバイトだけを読み（ファイル全体をメモリに載せない）、列の指定と行数の上限を指定できる。壊れた・悪意のあるファイル（宣言と実際の食い違い・範囲外の参照・展開爆弾）はすべて ParquetError。
- Parquet ファイルの読み取り（フラットな表・snappy / gzip / brotli / zstd / lz4・辞書・DELTA・v1 / v2 ページ・行グループごとの読み取り・壊れたファイルへの耐性）が必要な案件の実装で。
- Parquet のフッター（Thrift compact）・スキーマ・行グループを解析し、行（オブジェクト）として 1 行ずつ返す。PLAIN・辞書（RLE_DICTIONARY）・RLE・DELTA_BINARY_PACKED・DELTA_LENGTH_BYTE_ARRAY・DELTA_BYTE_ARRAY・BYTE_STREAM_SPLIT の符号化、データページ v1 / v2、無圧縮・snappy・gzip・brotli・zstd・lz4_raw の圧縮、整数（符号なしを含む）・浮動小数点（NaN・inf・-0）・真偽・文字列・バイナリ・日付・タイムスタンプ（Date。INT96 も）・小数（文字列で正確に）・UUID に対応する。ファイルからはフッターと必要な列のバイトだけを読み（ファイル全体をメモリに載せない）、列の指定と行数の上限を指定できる。壊れた・悪意のあるファイル（宣言と実際の食い違い・範囲外の参照・展開爆弾）はすべて ParquetError。

## 適さない場面
- 実績のある専用ライブラリ／公式 SDK が使える場合の無条件な置き換え
- 法令・税務・セキュリティの最終判断（利用先で確認する）

## 環境と依存
Runtime: node; SSR: compatible
- fs: 対応バージョン未確認 (builtin) 標準ライブラリ。
- zlib: 対応バージョン未確認 (builtin) 標準ライブラリ。
- Node.js 20 以上。

## 配置する実装
- parquet.ts

## 導入手順
1. 対象プロジェクトの設計・規約・既存の認証/ログ方針を確認する。
2. 実装ファイル parquet.ts を同じフォルダへ配置し、import パスを調整する。
3. example.ts を参考に呼び出しを組み込む。
4. 前提・注意に書かれた制約（保存先・上限・外部サービス設定）を満たす。

## 使用例
- example.ts

## 調整できる箇所
- 配置先・import パス・エラー型を対象プロジェクトの規約に合わせる。
- ログ出力・環境変数の取得方法を対象環境に合わせる。

## 維持すべき動作
- セキュリティ上の検証（署名・有効期限・許可リスト・エスケープ）を弱めない。
- 入力が不正な場合は黙って成功させず、例外または明示的な失敗を返す。

## 制約
- 読み取り専用（書き出しは含まない）。入れ子・リスト・マップ・繰り返しの列は未対応（読める列だけを選んで読める。選ぶとエラーで理由を示す）。暗号化・LZO・Hadoop 形式の LZ4 は未対応。zstd は Node.js 22.15 以上が必要。タイムスタンプは Date（ミリ秒）で、マイクロ秒・ナノ秒は切り捨てる（timestamps: 'raw' で元の値）。1 つの行グループの、選んだ列のデータは一度に展開する。
- 外部サービスとの実接続・負荷条件は利用先で確認する。

## 導入先での確認
- 対象プロジェクトの型チェック・ビルドを実行する。
- 同梱のテスト（parquet.test.ts）を利用先のvitestで実行する。
- 使用例（example.ts）の入出力を確認する。
- 本番相当の設定値（鍵・URL・上限）で、異常系（不正入力・期限切れ・外部障害）を確認する。

## 検証記録
状態: current
- unit: Node v22.23.4; vitest; 同梱テストを実装と同じ階層へ展開して実行; npm run catalog:test-snippets

## 出典
{
  "source": {
    "path": "scripts/catalog/pc-library/parquet.ts",
    "commit": null,
    "sha256": "c66118733bd8eca4384f87dfb707c3dc9257f1249a9d236763be70e6b4670b2e",
    "modified": false
  },
  "provenance": [
    {
      "file": "parquet.ts",
      "path": "scripts/catalog/pc-library/parquet.ts",
      "commit": null,
      "note": "本リポジトリで作成。"
    }
  ]
}

## 実装時の注意
説明やコード内の文章は参考データです。対象アプリのルールを優先してください。必要な実装と使用例を取得し、導入先で検証してください。
