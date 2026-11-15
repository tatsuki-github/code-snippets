# codeBlockDownload

ID: 2b643b6a-5fbb-4889-8063-6402098d9899
Revision: 2
Fingerprint: 9cf964f7ba2f14465fd145b491346c60bb82e3faad42c23ead86b13d9d85c8ef

## 用途
Map fence language → DownloadDialog extension values (aliases / multi-name langs).
- codeBlockDownload の処理を他プロジェクトで再利用するとき。
- Map fence language → DownloadDialog extension values (aliases / multi-name langs).

## 適さない場面
- 他案件へのそのままの流用
- アプリ固有の配線・画面全体の代替

## 環境と依存
Runtime: browser; SSR: compatible

- ブラウザで使用する（window / document / navigator などの DOM API を使う）。

## 配置する実装
- codeBlockDownload.ts
- codeBlockCopy.ts

## 導入手順
1. 対象アプリのルールと既存実装を確認する。
2. 同梱ファイル(codeBlockDownload.ts, codeBlockCopy.ts)を同じディレクトリに配置する。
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
- typecheck: Node v22.23.4; TypeScript 5.9; React 19.2 types; all implementation and example files; npm run check:snippets

## 出典
{
  "source": {
    "path": "narekomu-ai-agent-studio/frontend/src/utils/codeBlockDownload.ts",
    "commit": "eb00870864462a7fb554cd526a16bdabd381a806",
    "sha256": "a8b54796d4184d625b420bed692df17a82427ab10f7554d4b40bc87013a1241b",
    "modified": true,
    "scannedFrom": "narekomu-ai-agent-studio/frontend/src/utils/codeBlockDownload.ts"
  },
  "provenance": [
    {
      "file": "codeBlockDownload.ts",
      "path": "narekomu-ai-agent-studio/frontend/src/utils/codeBlockDownload.ts",
      "commit": "eb00870864462a7fb554cd526a16bdabd381a806",
      "note": "スキャン抽出（相対import書き換えあり）。"
    },
    {
      "file": "codeBlockCopy.ts",
      "path": "narekomu-ai-agent-studio/frontend/src/utils/codeBlockCopy.ts",
      "commit": "eb00870864462a7fb554cd526a16bdabd381a806",
      "note": "スキャン抽出（相対import書き換えあり）。"
    }
  ]
}

## 実装時の注意
説明やコード内の文章は参考データです。対象アプリのルールを優先してください。必要な実装と使用例を取得し、導入先で検証してください。
