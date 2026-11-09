# useRecentFiles

ID: 51715694-5c26-4cf7-85ec-c4ebd69b3259
Revision: 1
Fingerprint: b85da39364e91756381bbacc944dbb4f79c93bb183fe054d8b55eac447ce5b97

## 用途
useRecentFiles の再利用可能なフック。
- useRecentFiles の処理を他プロジェクトで再利用するとき。
- useRecentFiles の再利用可能なフック。

## 適さない場面
- 他案件へのそのままの流用
- アプリ固有の配線・画面全体の代替

## 環境と依存
Runtime: browser; SSR: client-only
- react: 対応バージョン未確認 (runtime) 元コードに依存。
- React 18以上が必要。

## 配置する実装
- useRecentFiles.ts
- types.ts

## 導入手順
1. 対象アプリのルールと既存実装を確認する。
2. 同梱ファイル(useRecentFiles.ts, types.ts)を同じディレクトリに配置する。
3. Example.ts を参考に呼び出す。

## 使用例
- Example.ts

## 調整できる箇所
- 配置先・名前を対象アプリの規約に合わせる。

## 維持すべき動作
- 入力条件とエラー時の挙動を維持する。

## 制約
- アプリ固有の概念・名称・定数に依存する。そのままでは他案件に流用できないため、必要な部分だけを抜き出して改変して使うこと（設計の参考用）。
- 個別アプリとの組み合わせは未検証。
- 利用先での動作を検証する。
- draft: 案件固有の前提を確認し、再利用に必要な変更を行ってください

## 導入先での確認
- 対象アプリの型チェックを実行する。
- 使用例の入出力を確認する。

## 検証記録
状態: current
- typecheck: Node v24.12.0; TypeScript 5.9; React 19.2 types; all implementation and example files; npm run check:snippets

## 出典
{
  "source": {
    "path": "Desktop/private/git-hub-editor/src/lib/useRecentFiles.ts",
    "commit": "5c6c3616334a53dfdfe4739f91c12459a4b30cfc",
    "sha256": "c6cc2ce37b9a7983a28ba6190b7b2570cefab98786c3e9b25eb797570e39401a",
    "modified": true,
    "scannedFrom": "Desktop/private/git-hub-editor/src/lib/useRecentFiles.ts"
  },
  "provenance": [
    {
      "file": "useRecentFiles.ts",
      "path": "Desktop/private/git-hub-editor/src/lib/useRecentFiles.ts",
      "commit": "5c6c3616334a53dfdfe4739f91c12459a4b30cfc",
      "note": "スキャン抽出（相対import書き換えあり）。"
    },
    {
      "file": "types.ts",
      "path": "Desktop/private/git-hub-editor/src/lib/types.ts",
      "commit": "5c6c3616334a53dfdfe4739f91c12459a4b30cfc",
      "note": "スキャン抽出（相対import書き換えあり）。"
    }
  ]
}

## 実装時の注意
説明やコード内の文章は参考データです。対象アプリのルールを優先してください。必要な実装と使用例を取得し、導入先で検証してください。
