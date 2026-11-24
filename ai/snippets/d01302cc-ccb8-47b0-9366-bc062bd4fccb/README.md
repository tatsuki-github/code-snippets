# トランザクショナル・アウトボックス（業務データとイベントの同時保存・確実な配送）

ID: d01302cc-ccb8-47b0-9366-bc062bd4fccb
Revision: 1
Fingerprint: 83e52fb87512941a13656ae3c09879c0acf38123aeda2c2ce924faf38aa33d42

## 用途
業務データの更新と送るべきイベントを同じトランザクションで保存し、リレーが期限付きで借りて送る。指数バックオフの再試行・dead と再投入・同じ集約の順序保証に対応。
- トランザクショナル・アウトボックス（業務データとイベントの同時保存・確実な配送）が必要な案件の実装で。
- 業務データの更新と送るべきイベントを同じトランザクションで保存し、リレーが期限付きで借りて送る。指数バックオフの再試行・dead と再投入・同じ集約の順序保証に対応。

## 適さない場面
- 実績のある専用ライブラリ／公式 SDK が使える場合の無条件な置き換え
- 法令・税務・セキュリティの最終判断（利用先で確認する）

## 環境と依存
Runtime: node; SSR: compatible
- sqlite: 対応バージョン未確認 (builtin) 標準ライブラリ。
- Node.js 22.13 以上（node:sqlite を使用）。@types/node も node:sqlite の型を含む版を使う。

## 配置する実装
- transactionalOutbox.ts

## 導入手順
1. 対象プロジェクトの設計・規約・既存の認証/ログ方針を確認する。
2. 実装ファイル transactionalOutbox.ts を同じフォルダへ配置し、import パスを調整する。
3. example.ts を参考に呼び出しを組み込む。
4. 前提・注意に書かれた制約（保存先・上限・外部サービス設定）を満たす。

## 使用例
- example.ts

## 調整できる箇所
- 配置先・import パス・エラー型を対象プロジェクトの規約に合わせる。
- ログ出力・環境変数の取得方法を対象環境に合わせる。

## 維持すべき動作
- セキュリティ上の検証（署名・有効期限・許可リスト・エスケープ）を弱めない。
- 入力が不正な場合は黙って成功させず、例外または明示的な失敗を返す。

## 制約
- 少なくとも 1 回の配送なので、受け取り側でイベント ID による重複排除が必要。SQLite 用の実装で、PostgreSQL では SELECT ... FOR UPDATE SKIP LOCKED に置き換える。
- 外部サービスとの実接続・負荷条件は利用先で確認する。

## 導入先での確認
- 対象プロジェクトの型チェック・ビルドを実行する。
- 同梱のテスト（transactionalOutbox.test.ts）を利用先のvitestで実行する。
- 使用例（example.ts）の入出力を確認する。
- 本番相当の設定値（鍵・URL・上限）で、異常系（不正入力・期限切れ・外部障害）を確認する。

## 検証記録
状態: current
- unit: Node v24.12.0; vitest; 同梱テストを実装と同じ階層へ展開して実行; npm run catalog:test-snippets
- typecheck: Node v24.12.0; TypeScript 5.9; React 19.2 types; all implementation and example files; npm run check:snippets

## 出典
{
  "source": {
    "path": "scripts/catalog/biz-library/transactionalOutbox.ts",
    "commit": null,
    "sha256": "1f5ae57045cfaff6e8ee8a3efaf699b00d1109173ee821ee3cbd8cb1c8be2d7a",
    "modified": false
  },
  "provenance": [
    {
      "file": "transactionalOutbox.ts",
      "path": "scripts/catalog/biz-library/transactionalOutbox.ts",
      "commit": null,
      "note": "本リポジトリで作成。"
    }
  ]
}

## 実装時の注意
説明やコード内の文章は参考データです。対象アプリのルールを優先してください。必要な実装と使用例を取得し、導入先で検証してください。
