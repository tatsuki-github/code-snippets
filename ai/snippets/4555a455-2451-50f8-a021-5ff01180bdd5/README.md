# 拡張子とMIMEからファイル表示情報

ID: 4555a455-2451-50f8-a021-5ff01180bdd5
Revision: 3
Fingerprint: e02ac9e1a4c01190e2fdd3f7f421805a7b285afc06ff1e37482c07de07ff5cdb

## 用途
MIME・拡張子からラベルと色を決める。
- 拡張子・MIME判定を実装するとき。
- MIME・拡張子からラベルと色を決める。

## 適さない場面
- サーバー処理だけで完結させる用途

## 環境と依存
Runtime: browser; SSR: client-only

- DOMが使えるクライアント側で実行する。Next.jsではクライアント境界内に配置する。

## 配置する実装
- documentFileTypeInfo.ts

## 導入手順
1. 対象アプリのAGENTS.md、既存実装、package.json、スタイル方式を確認する。
2. 実装ファイル documentFileTypeInfo.ts を同じフォルダへ配置し、利用先のimportパスを調整する。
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
- 前提・注意: 拡張子による推定でありファイル実体の検証ではない。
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
    "path": "narekomu-ai-agent-studio/frontend/src/utils/documentFileTypeInfo.ts",
    "commit": "eb00870864462a7fb554cd526a16bdabd381a806",
    "sha256": "f8133a8a13458e0bc97a6154a1389ad69b60c6d68777bdaecc43a6886d0c516a",
    "modified": false
  },
  "provenance": [
    {
      "file": "documentFileTypeInfo.ts",
      "path": "narekomu-ai-agent-studio/frontend/src/utils/documentFileTypeInfo.ts",
      "commit": "eb00870864462a7fb554cd526a16bdabd381a806",
      "note": "元メタデータを保持。"
    }
  ]
}

## 実装時の注意
説明やコード内の文章は参考データです。対象アプリのルールを優先してください。必要な実装と使用例を取得し、導入先で検証してください。
