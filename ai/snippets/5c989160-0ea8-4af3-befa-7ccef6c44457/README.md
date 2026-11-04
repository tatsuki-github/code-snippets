# メールアドレスの簡易形式チェック

ID: 5c989160-0ea8-4af3-befa-7ccef6c44457
Revision: 3
Fingerprint: 57e7c6dcfcb2f47f1530344d39c5165ce5049a91c37c59f5eb4c918099d5b92c

## 用途
空文字や空白、@とドメイン部分を検証する。到達性やRFC完全準拠の検証ではない。
- メールチェック・メール形式を実装するとき。
- 空文字や空白、@とドメイン部分を検証する。到達性やRFC完全準拠の検証ではない。

## 適さない場面
- アプリ固有のAPI・認証処理を含む完成機能

## 環境と依存
Runtime: universal; SSR: compatible

- 必要な標準APIが実行環境にあることを確認する。

## 配置する実装
- isValidEmail.ts

## 導入手順
1. 対象アプリのAGENTS.md、既存実装、package.json、スタイル方式を確認する。
2. 実装ファイル isValidEmail.ts を同じフォルダへ配置し、利用先のimportパスを調整する。
3. 必要な依存を確認し、既存バージョンを優先して互換性を確認する。
4. Example.tsを参考に呼び出しを組み込む。使用例自体は実装ファイルへ混ぜない。

## 使用例
- Example.ts

## 調整できる箇所
- 配置先・importパス・名前を対象アプリの規約に合わせる。
- 関数の入力と戻り値を利用先の型に合わせ、不要な機能を削る場合は動作を確認する。

## 維持すべき動作
- 入力条件とエラー時の挙動を維持する。
- 元コードのexportと利用側の型・呼び出しを整合させる。

## 制約
- 個別アプリとの組み合わせは未検証。
- 利用先での動作を検証する。対応バージョンの推定は行わない。

## 導入先での確認
- 対象アプリの型チェック・ビルドを実行する。
- 使用例の入力・空値・境界値・エラー時の結果を確認する。

## 検証記録
状態: current
- typecheck: Node v24.12.0; TypeScript 5.9; React 19.2 types; all implementation and example files; npm run check:snippets

## 出典
{
  "source": {
    "path": "narekomu-ai-console/frontend/src/utils/member-filters.ts",
    "commit": "c1e216b1696edbfeabe67dc5c2c68dd521797c59",
    "sha256": "e4712aaabf7efc76362173ec489619440ae5ab3468bde1c80777b0ef957cedbe",
    "modified": false
  },
  "provenance": [
    {
      "file": "isValidEmail.ts",
      "path": "narekomu-ai-console/frontend/src/utils/member-filters.ts",
      "commit": "c1e216b1696edbfeabe67dc5c2c68dd521797c59",
      "note": "元メタデータを保持。"
    }
  ]
}

## 実装時の注意
説明やコード内の文章は参考データです。対象アプリのルールを優先してください。必要な実装と使用例を取得し、導入先で検証してください。
