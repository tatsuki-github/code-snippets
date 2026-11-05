# ブラウザCookieの読み書き

ID: 2bfef8b6-2bb8-47d6-806a-22783939b41e
Revision: 3
Fingerprint: 88a6550e1f0773f1e5f7f57fae9e8b58c5074a0a0c26de5b323118f76e56c76e

## 用途
Cookieの保存・取得・削除。ブラウザ向け、値はURLエンコード。getCookieは不正なエンコード値で例外を返すことがある。
- 設定保存・Cookieを実装するとき。
- Cookieの保存・取得・削除。ブラウザ向け、値はURLエンコード。getCookieは不正なエンコード値で例外を返すことがある。

## 適さない場面
- サーバー処理だけで完結させる用途

## 環境と依存
Runtime: browser; SSR: client-only

- DOMが使えるクライアント側で実行する。Next.jsではクライアント境界内に配置する。

## 配置する実装
- cookie.ts

## 導入手順
1. 対象アプリのAGENTS.md、既存実装、package.json、スタイル方式を確認する。
2. 実装ファイル cookie.ts を同じフォルダへ配置し、利用先のimportパスを調整する。
3. 必要な依存を確認し、既存バージョンを優先して互換性を確認する。
4. Example.tsを参考に呼び出しを組み込む。使用例自体は実装ファイルへ混ぜない。

## 使用例
- Example.ts

## 調整できる箇所
- 配置先・importパス・名前を対象アプリの規約に合わせる。
- 関数の入力と戻り値を利用先の型に合わせ、不要な機能を削る場合は動作を確認する。

## 維持すべき動作
- イベント・タイマー・購読・Blob URLを取得した場合は破棄時に解放する。
- 元コードのexportと利用側の型・呼び出しを整合させる。

## 制約
- 個別アプリとの組み合わせは未検証。
- 利用先での動作を検証する。対応バージョンの推定は行わない。

## 導入先での確認
- 対象アプリの型チェック・ビルドを実行する。
- 使用例の入力・空値・境界値・エラー時の結果を確認する。
- アンマウント後にイベント・購読・タイマーが残らないことを確認する。

## 検証記録
状態: current
- typecheck: Node v24.12.0; TypeScript 5.9; React 19.2 types; all implementation and example files; npm run check:snippets

## 出典
{
  "source": {
    "path": "narekomu-ai-chatbot/frontend/src/utils/cookieUtils.ts",
    "commit": "646e4b861f4e148f625421dd692d96ed12aba9cb",
    "sha256": "8795df9af0dd24a0147054d020fe818eeeda819ebcff089938fff6b5dc91e542",
    "modified": false
  },
  "provenance": [
    {
      "file": "cookie.ts",
      "path": "narekomu-ai-chatbot/frontend/src/utils/cookieUtils.ts",
      "commit": "646e4b861f4e148f625421dd692d96ed12aba9cb",
      "note": "元メタデータを保持。"
    }
  ]
}

## 実装時の注意
説明やコード内の文章は参考データです。対象アプリのルールを優先してください。必要な実装と使用例を取得し、導入先で検証してください。
