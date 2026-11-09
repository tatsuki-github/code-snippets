# HTTPヘッダーのログマスキング

ID: 8c8e679d-7b82-46b1-95e6-137883c0f91e
Revision: 4
Fingerprint: 50fb4db5fb7ca1cdad38b13d27937316cda00beb8164196337b9c521623845c4

## 用途
構造化ログ用にリクエストヘッダーとCookie値をコピーし、機微値をマスクする。
- ログマスク・ヘッダー秘匿を実装するとき。
- 構造化ログ用にリクエストヘッダーとCookie値をコピーし、機微値をマスクする。

## 適さない場面
- 他案件へのそのままの流用
- ブラウザへ直接配布する用途

## 環境と依存
Runtime: node; SSR: compatible
- http: 対応バージョン未確認 (builtin) IncomingHttpHeaders 型に使用。
- Node.js環境で使用する。

## 配置する実装
- httpLogRedaction.ts

## 導入手順
1. 対象アプリのAGENTS.md、既存実装、package.json、スタイル方式を確認する。
2. 実装ファイル httpLogRedaction.ts を同じフォルダへ配置し、利用先のimportパスを調整する。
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
- アプリ固有の概念・名称・定数に依存する。そのままでは他案件に流用できないため、必要な部分だけを抜き出して改変して使うこと（設計の参考用）。
- 前提・注意: Authorization・Cookie 等を [REDACTED] にする。アプリ固有ヘッダー名は利用先で拡張する。
- 利用先での動作を検証する。対応バージョンの推定は行わない。
- draft: 案件固有の前提を確認し、再利用に必要な変更を行ってください

## 導入先での確認
- 対象アプリの型チェック・ビルドを実行する。
- 使用例の入力・空値・境界値・エラー時の結果を確認する。

## 検証記録
状態: current
- typecheck: Node v24.12.0; TypeScript 5.9; React 19.2 types; all implementation and example files; npm run check:snippets

## 出典
{
  "source": {
    "path": "narekomu-ai-chatbot/backend/src/utils/httpLogRedaction.ts",
    "commit": "1af081ca97ae3e2f52b2b1e19566064f5f05e5e5",
    "sha256": "6fa513ab54175c8425a05bd72064295b2513ece86888bfd7070a89a0d12e51c0",
    "modified": true
  },
  "provenance": [
    {
      "file": "httpLogRedaction.ts",
      "path": "narekomu-ai-chatbot/backend/src/utils/httpLogRedaction.ts",
      "commit": "1af081ca97ae3e2f52b2b1e19566064f5f05e5e5",
      "note": "元メタデータを保持。"
    }
  ]
}

## 実装時の注意
説明やコード内の文章は参考データです。対象アプリのルールを優先してください。必要な実装と使用例を取得し、導入先で検証してください。
