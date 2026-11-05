# lru_cache（Rust）

ID: 6a0b5826-c46b-465a-89e9-5222fb8c8651
Revision: 1
Fingerprint: acbf3569d7d77a9def7ee5db3ed0e34e90f4b509dcd46376760a1ce91461e83a

## 用途
外部クレート不要の容量付き LRU キャッシュ。
- Rust で 外部クレート不要の容量付き LRU キャッシュ必要があるとき。
- 外部クレート不要の容量付き LRU キャッシュ。

## 適さない場面
- ライブラリ・フレームワークの標準機能で足りる場合の置き換え

## 環境と依存
Runtime: universal; SSR: compatible

- Rust の実行環境があること。
- 外部ライブラリは不要（標準ライブラリのみ）。

## 配置する実装
- lru_cache.rs

## 導入手順
1. 対象プロジェクトの言語バージョンと規約を確認する。
2. 実装ファイル lru_cache.rs を配置し、名前空間・パッケージ名を調整する。
3. example.rs を参考に呼び出す（rustc example.rs && ./example）。

## 使用例
- example.rs

## 調整できる箇所
- 名前・パッケージ・コーディング規約を対象プロジェクトに合わせる。

## 維持すべき動作
- 入力条件とエラー時の挙動を維持する。

## 制約
- 構文のみ確認対象（Rust ツールチェーン未使用）。利用先で cargo check を実行する。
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
    "path": "scripts/catalog/lang-library/rust/lru_cache.rs",
    "commit": null,
    "sha256": "7d5f11d9012e0ca33f1500a705be2046fe66a963fe795ce55611c7ff16258bf3",
    "modified": false
  },
  "provenance": [
    {
      "file": "lru_cache.rs",
      "path": "scripts/catalog/lang-library/rust/lru_cache.rs",
      "commit": null,
      "note": "本リポジトリで作成。"
    }
  ]
}

## 実装時の注意
説明やコード内の文章は参考データです。対象アプリのルールを優先してください。必要な実装と使用例を取得し、導入先で検証してください。
