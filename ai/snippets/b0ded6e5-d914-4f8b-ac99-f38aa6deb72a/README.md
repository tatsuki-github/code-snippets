# Debouncer（Swift）

ID: b0ded6e5-d914-4f8b-ac99-f38aa6deb72a
Revision: 1
Fingerprint: cbb12e40ac0e07b139ba9128acdd71278b11d85bb382ed33f4e28eb66bcc20ba

## 用途
連続呼び出しをまとめて最後の 1 回だけ実行するデバウンサー。
- Swift で 連続呼び出しをまとめて最後の 1 回だけ実行するデバウンサー必要があるとき。
- 連続呼び出しをまとめて最後の 1 回だけ実行するデバウンサー。

## 適さない場面
- ライブラリ・フレームワークの標準機能で足りる場合の置き換え

## 環境と依存
Runtime: universal; SSR: compatible
- Foundation: 対応バージョン未確認 (builtin) 標準ライブラリ。
- Swift の実行環境があること。
- 外部ライブラリは不要（標準ライブラリのみ）。

## 配置する実装
- Debouncer.swift

## 導入手順
1. 対象プロジェクトの言語バージョンと規約を確認する。
2. 実装ファイル Debouncer.swift を配置し、名前空間・パッケージ名を調整する。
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
- typecheck: Node v24.12.0; TypeScript 5.9; React 19.2 types; all implementation and example files; npm run check:snippets

## 出典
{
  "source": {
    "path": "scripts/catalog/lang-library/swift/Debouncer.swift",
    "commit": null,
    "sha256": "f23f73d49dce99cfc2d931ecbef4ad1d1d7c9d806414af5461b52fe3af002e36",
    "modified": false
  },
  "provenance": [
    {
      "file": "Debouncer.swift",
      "path": "scripts/catalog/lang-library/swift/Debouncer.swift",
      "commit": null,
      "note": "本リポジトリで作成。"
    }
  ]
}

## 実装時の注意
説明やコード内の文章は参考データです。対象アプリのルールを優先してください。必要な実装と使用例を取得し、導入先で検証してください。
