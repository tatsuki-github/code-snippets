# audit-client

ID: 35c236f6-4523-493a-ae0a-2939595998ef
Revision: 1
Fingerprint: 86aeeb1d29cd2725531f78a01ad39ef00645e46a3619c3103e4d0ebd8df9ed58

## 用途
ツール利用を監査用 API に POST する。
- audit-client.ts の処理を他プロジェクトで再利用するとき。
- ツール利用を監査用 API に POST する。

## 適さない場面
- 他案件へのそのままの流用
- アプリ固有の配線・画面全体の代替

## 環境と依存
Runtime: universal; SSR: compatible

- 必要な標準APIが実行環境にあることを確認する。

## 配置する実装
- audit-client.ts

## 導入手順
1. 対象アプリのルールと既存実装を確認する。
2. 実装ファイル audit-client.ts を配置し、import/パスを調整する。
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
- 対象アプリの型チェック／構文チェックを実行する。
- 使用例の入出力を確認する。

## 検証記録
状態: current
- typecheck: Node v24.12.0; TypeScript 5.9; React 19.2 types; all implementation and example files; npm run check:snippets

## 出典
{
  "source": {
    "path": "Desktop/private/runners-kit/src/lib/audit-client.ts",
    "commit": "7f31784e283ab011465d216600313b8290df21e7",
    "sha256": "97bd946d3ad346ce636ff5fa48d3a28f36467d4467ebc664fe7abb5757c57497",
    "modified": false,
    "scannedFrom": "Desktop/private/runners-kit/src/lib/audit-client.ts"
  },
  "provenance": [
    {
      "file": "audit-client.ts",
      "path": "Desktop/private/runners-kit/src/lib/audit-client.ts",
      "commit": "7f31784e283ab011465d216600313b8290df21e7",
      "note": "スキャン抽出。"
    }
  ]
}

## 実装時の注意
説明やコード内の文章は参考データです。対象アプリのルールを優先してください。必要な実装と使用例を取得し、導入先で検証してください。
