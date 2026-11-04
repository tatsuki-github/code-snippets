# ネスト対応スクロールロック

ID: 9a413373-51ba-5869-8239-d9d077b5e41a
Revision: 3
Fingerprint: 4e23004b3c57b3baa0698c7b92ccd331befc5c93885257e5732a642d9e0bfedd

## 用途
参照カウントでモーダル背面のスクロールを制御する。
- スクロール停止・背景固定を実装するとき。
- 参照カウントでモーダル背面のスクロールを制御する。

## 適さない場面
- サーバー処理だけで完結させる用途

## 環境と依存
Runtime: browser; SSR: client-only

- DOMが使えるクライアント側で実行する。Next.jsではクライアント境界内に配置する。

## 配置する実装
- dialogBodyScrollLock.ts

## 導入手順
1. 対象アプリのAGENTS.md、既存実装、package.json、スタイル方式を確認する。
2. 実装ファイル dialogBodyScrollLock.ts を同じフォルダへ配置し、利用先のimportパスを調整する。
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
- 前提・注意: ブラウザ専用。取得した解放関数を必ず呼ぶ。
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
    "path": "narekomu-ai-chatbot/frontend/src/utils/dialogBodyScrollLock.ts",
    "commit": "646e4b861f4e148f625421dd692d96ed12aba9cb",
    "sha256": "4eb77fbb3febec6ad4d5148b5a08ef34ac9d635dbac442d302d2c348e7910321",
    "modified": false
  },
  "provenance": [
    {
      "file": "dialogBodyScrollLock.ts",
      "path": "narekomu-ai-chatbot/frontend/src/utils/dialogBodyScrollLock.ts",
      "commit": "646e4b861f4e148f625421dd692d96ed12aba9cb",
      "note": "元メタデータを保持。"
    }
  ]
}

## 実装時の注意
説明やコード内の文章は参考データです。対象アプリのルールを優先してください。必要な実装と使用例を取得し、導入先で検証してください。
