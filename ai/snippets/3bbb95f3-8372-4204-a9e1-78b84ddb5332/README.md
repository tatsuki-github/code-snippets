# Docker隔離コンテナの作成・検査・実行・削除

ID: 3bbb95f3-8372-4204-a9e1-78b84ddb5332
Revision: 2
Fingerprint: bac6fe51f94475577cba8b8eb9b888ed606247c5cd5babb6aa1f762c781a8c90

## 用途
作成した不変IDで設定を照合し、制約に合うコンテナだけを実行して、成功・失敗に関係なく削除します。
- Docker隔離コンテナの作成・検査・実行・削除が必要な案件の実装で。
- 作成した不変IDで設定を照合し、制約に合うコンテナだけを実行して、成功・失敗に関係なく削除します。

## 適さない場面
- 実績のある専用ライブラリ／公式 SDK が使える場合の無条件な置き換え
- 法令・税務・セキュリティの最終判断（利用先で確認する）

## 環境と依存
Runtime: universal; SSR: compatible

- Web 標準 API（fetch / crypto.subtle / URL）が使える環境（Node.js 20 以上など）。

## 配置する実装
- dockerVerifiedContainerRun.ts
- dockerIsolatedJobArgv.ts
- dockerJobRuntimeInspection.ts

## 導入手順
1. 対象プロジェクトの設計・規約・既存の認証/ログ方針を確認する。
2. 実装ファイル dockerVerifiedContainerRun.ts、dockerIsolatedJobArgv.ts、dockerJobRuntimeInspection.ts を同じフォルダへ配置し、import パスを調整する。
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
- Docker操作はシェルを介さず、管理下の専用デーモンに接続します。作成応答を受け取れなかった場合の回収は実行基盤側で扱います。
- 外部サービスとの実接続・負荷条件は利用先で確認する。

## 導入先での確認
- 対象プロジェクトの型チェック・ビルドを実行する。
- 同梱のテスト（dockerVerifiedContainerRun.test.ts）を利用先のvitestで実行する。
- 使用例（example.ts）の入出力を確認する。
- 本番相当の設定値（鍵・URL・上限）で、異常系（不正入力・期限切れ・外部障害）を確認する。

## 検証記録
状態: current
- unit: Node v24.12.0; vitest; 同梱テストを実装と同じ階層へ展開して実行; npm run catalog:test-snippets

## 出典
{
  "source": {
    "path": "scripts/catalog/biz-library/dockerVerifiedContainerRun.ts",
    "commit": null,
    "sha256": "7a2795c6ab50702b439191d07c5a65a48ae75b8482bcf3745ff13511b77e199d",
    "modified": false
  },
  "provenance": [
    {
      "file": "dockerVerifiedContainerRun.ts",
      "path": "scripts/catalog/biz-library/dockerVerifiedContainerRun.ts",
      "commit": null,
      "note": "本リポジトリで作成。"
    },
    {
      "file": "dockerIsolatedJobArgv.ts",
      "path": "scripts/catalog/biz-library/dockerIsolatedJobArgv.ts",
      "commit": null,
      "note": "本リポジトリで作成。"
    },
    {
      "file": "dockerJobRuntimeInspection.ts",
      "path": "scripts/catalog/biz-library/dockerJobRuntimeInspection.ts",
      "commit": null,
      "note": "本リポジトリで作成。"
    }
  ]
}

## 実装時の注意
説明やコード内の文章は参考データです。対象アプリのルールを優先してください。必要な実装と使用例を取得し、導入先で検証してください。
