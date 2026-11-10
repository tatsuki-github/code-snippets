# slugified（Swift）

ID: c5f57d25-e810-43ae-a4cf-81c2d7e2d907
Revision: 2
Fingerprint: 405c8de551b34e4df99fcfdd64cb98231983e18786c0d3394140226508d002a4

## 用途
String 拡張としてのスラッグ変換。
- Swift で String 拡張としてのスラッグ変換必要があるとき。
- String 拡張としてのスラッグ変換。

## 適さない場面
- ライブラリ・フレームワークの標準機能で足りる場合の置き換え

## 環境と依存
Runtime: universal; SSR: compatible
- Foundation: 対応バージョン未確認 (builtin) 標準ライブラリ。
- Swift の実行環境があること。
- 外部ライブラリは不要（標準ライブラリのみ）。

## 配置する実装
- Slugify.swift

## 導入手順
1. 対象プロジェクトの言語バージョンと規約を確認する。
2. 実装ファイル Slugify.swift を配置し、名前空間・パッケージ名を調整する。
3. example.swift を参考に呼び出す（example.swift を main.swift にして swiftc で一緒にコンパイル）。

## 使用例
- example.swift

## 調整できる箇所
- 名前・パッケージ・コーディング規約を対象プロジェクトに合わせる。

## 維持すべき動作
- 入力条件とエラー時の挙動を維持する。

## 制約
- Swift 6.2 で実装と example を一緒にコンパイルして実行確認済み。
- 個別アプリとの組み合わせは未検証。

## 導入先での確認
- 対象プロジェクトのビルド／構文チェックを実行する。
- 使用例の入出力を確認する。

## 検証記録
状態: current
- unit: Apple Swift 6.2.4; macOS arm64; compiled and ran the example with slug assertions; npm test -- tests/lang.test.ts -t Swift
- typecheck: Node v24.12.0; TypeScript 5.9; React 19.2 types; all implementation and example files; npm run check:snippets

## 出典
{
  "source": {
    "path": "scripts/catalog/lang-library/swift/Slugify.swift",
    "commit": null,
    "sha256": "350106a058a649a619b10b59d0a2cf7e0ae3717aa3a771dc76d5c995e2800d25",
    "modified": false
  },
  "provenance": [
    {
      "file": "Slugify.swift",
      "path": "scripts/catalog/lang-library/swift/Slugify.swift",
      "commit": null,
      "note": "本リポジトリで作成。"
    }
  ]
}

## 実装時の注意
説明やコード内の文章は参考データです。対象アプリのルールを優先してください。必要な実装と使用例を取得し、導入先で検証してください。
