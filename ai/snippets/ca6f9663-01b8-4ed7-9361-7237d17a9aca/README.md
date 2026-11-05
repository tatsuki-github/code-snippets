# 線と矩形の交差・距離判定

ID: ca6f9663-01b8-4ed7-9361-7237d17a9aca
Revision: 3
Fingerprint: 8d9b6efcc3b8d42806add283ff2ce497157b95dd36686d0867880dd48aa79430

## 用途
ホワイトボード等のヒットテスト用幾何関数群。座標は同じ座標系を使用し、矩形の幅・高さは非負とする。
- 当たり判定・交差判定を実装するとき。
- ホワイトボード等のヒットテスト用幾何関数群。座標は同じ座標系を使用し、矩形の幅・高さは非負とする。

## 適さない場面
- アプリ固有のAPI・認証処理を含む完成機能

## 環境と依存
Runtime: universal; SSR: compatible

- 必要な標準APIが実行環境にあることを確認する。

## 配置する実装
- eraserUtils.ts

## 導入手順
1. 対象アプリのAGENTS.md、既存実装、package.json、スタイル方式を確認する。
2. 実装ファイル eraserUtils.ts を同じフォルダへ配置し、利用先のimportパスを調整する。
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
- typecheck: Node v24.22.1; TypeScript 5.9; React 19.2 types; all implementation and example files; npm run check:snippets

## 出典
{
  "source": {
    "path": "narekomu-ai-agent-studio/frontend/src/utils/eraserUtils.ts",
    "commit": "eb00870864462a7fb554cd526a16bdabd381a806",
    "sha256": "1d32db6f254001b0b597345137af2b1d624c5537a7b15da5716d9a01e3637604",
    "modified": false
  },
  "provenance": [
    {
      "file": "eraserUtils.ts",
      "path": "narekomu-ai-agent-studio/frontend/src/utils/eraserUtils.ts",
      "commit": "eb00870864462a7fb554cd526a16bdabd381a806",
      "note": "元メタデータを保持。"
    }
  ]
}

## 実装時の注意
説明やコード内の文章は参考データです。対象アプリのルールを優先してください。必要な実装と使用例を取得し、導入先で検証してください。
