# 同一オリジンreturnToのサニタイズ

ID: 6fb813b6-edc7-4ce6-985d-ffbf5793ab94
Revision: 2
Fingerprint: 644b44c9350e92aa42d17d1d3eae1bc10e36e3c2d49fb719e673242bebc4a38d

## 用途
相対パスの returnTo を同一オリジンに限定し、オープンリダイレクトを防ぐ。
- returnTo・オープンリダイレクトを実装するとき。
- 相対パスの returnTo を同一オリジンに限定し、オープンリダイレクトを防ぐ。

## 適さない場面
- アプリ固有のAPI・認証処理を含む完成機能

## 環境と依存
Runtime: universal; SSR: compatible

- 必要な標準APIが実行環境にあることを確認する。

## 配置する実装
- sanitizeReturnPath.ts

## 導入手順
1. 対象アプリのAGENTS.md、既存実装、package.json、スタイル方式を確認する。
2. 実装ファイル sanitizeReturnPath.ts を同じフォルダへ配置し、利用先のimportパスを調整する。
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
- 前提・注意: 絶対URL・プロトコル相対・スキーム付きは拒否。拒否パス判定は呼び出し側で渡す。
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
    "path": "narekomu-ai-chatbot/frontend/src/utils/authReturnTo.ts",
    "commit": "1af081ca97ae3e2f52b2b1e19566064f5f05e5e5",
    "sha256": "18d54e54d97f0de380558050447e65593fcd7e0367862df3f111a4b1ccc941bd",
    "modified": true,
    "extractedFile": "sanitizeReturnPath.ts"
  },
  "provenance": [
    {
      "file": "sanitizeReturnPath.ts",
      "path": "narekomu-ai-chatbot/frontend/src/utils/authReturnTo.ts",
      "commit": "1af081ca97ae3e2f52b2b1e19566064f5f05e5e5",
      "note": "authApiBase / isPublicAuthPath 依存を外し、origin と任意の pathname 判定を引数化した。"
    }
  ]
}

## 実装時の注意
説明やコード内の文章は参考データです。対象アプリのルールを優先してください。必要な実装と使用例を取得し、導入先で検証してください。
