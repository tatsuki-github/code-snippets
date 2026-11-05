# SAML returnToの安全な解決

ID: 4f05dfdb-a760-4fb2-b19f-96eb139f748b
Revision: 2
Fingerprint: ab7636dd524dcd73af356ba76d52e813d4de642e97c0c1ca079b33664b7508c4

## 用途
サインイン後のリダイレクト先を許可オリジン内の絶対URLに正規化し、オープンリダイレクトを防ぐ。
- returnTo・オープンリダイレクトを実装するとき。
- サインイン後のリダイレクト先を許可オリジン内の絶対URLに正規化し、オープンリダイレクトを防ぐ。

## 適さない場面
- アプリ固有のAPI・認証処理を含む完成機能

## 環境と依存
Runtime: universal; SSR: compatible

- 必要な標準APIが実行環境にあることを確認する。

## 配置する実装
- samlReturnToValidation.ts

## 導入手順
1. 対象アプリのAGENTS.md、既存実装、package.json、スタイル方式を確認する。
2. 実装ファイル samlReturnToValidation.ts を同じフォルダへ配置し、利用先のimportパスを調整する。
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
- 前提・注意: 相対パスは frontendOrigin を基準に解決。不許可・不正形式は null。
- 利用先での動作を検証する。対応バージョンの推定は行わない。

## 導入先での確認
- 対象アプリの型チェック・ビルドを実行する。
- 使用例の入力・空値・境界値・エラー時の結果を確認する。

## 検証記録
状態: current
- typecheck: Node v24.22.1; TypeScript 5.9; React 19.2 types; all implementation and example files; npm run check:snippets

## 出典
{
  "source": {
    "path": "narekomu-ai-chatbot/backend/src/utils/samlReturnToValidation.ts",
    "commit": "1af081ca97ae3e2f52b2b1e19566064f5f05e5e5",
    "sha256": "9bfd0d5757b2bb737112372f07ed969e3239a2f70b21f9c44c0a737437bbc1c2",
    "modified": false
  },
  "provenance": [
    {
      "file": "samlReturnToValidation.ts",
      "path": "narekomu-ai-chatbot/backend/src/utils/samlReturnToValidation.ts",
      "commit": "1af081ca97ae3e2f52b2b1e19566064f5f05e5e5",
      "note": "元メタデータを保持。"
    }
  ]
}

## 実装時の注意
説明やコード内の文章は参考データです。対象アプリのルールを優先してください。必要な実装と使用例を取得し、導入先で検証してください。
