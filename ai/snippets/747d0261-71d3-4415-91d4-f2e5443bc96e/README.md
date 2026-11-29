# RAG資料の版と閲覧権限の評価順序

ID: 747d0261-71d3-4415-91d4-f2e5443bc96e
Revision: 2
Fingerprint: 5248a065658cf29830b86ecd02074d4e8c2a973459cc0887ce0779c05b7ce3a5

## 用途
資料の有効版を先に確定し、新版で閲覧権限が外れた利用者に旧版が出ないようにします。
- RAG資料の版と閲覧権限の評価順序が必要な案件の実装で。
- 資料の有効版を先に確定し、新版で閲覧権限が外れた利用者に旧版が出ないようにします。

## 適さない場面
- 実績のある専用ライブラリ／公式 SDK が使える場合の無条件な置き換え
- 法令・税務・セキュリティの最終判断（利用先で確認する）

## 環境と依存
Runtime: universal; SSR: compatible

- Web 標準 API（fetch / crypto.subtle / URL）が使える環境（Node.js 20 以上など）。

## 配置する実装
- ragRevisionAcl.ts

## 導入手順
1. 対象プロジェクトの設計・規約・既存の認証/ログ方針を確認する。
2. 実装ファイル ragRevisionAcl.ts を同じフォルダへ配置し、import パスを調整する。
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
- 候補には最新版と権限変更・削除の記録を含めます。検索の前段でもテナントを絞り込みます。
- 外部サービスとの実接続・負荷条件は利用先で確認する。

## 導入先での確認
- 対象プロジェクトの型チェック・ビルドを実行する。
- 同梱のテスト（ragRevisionAcl.test.ts）を利用先のvitestで実行する。
- 使用例（example.ts）の入出力を確認する。
- 本番相当の設定値（鍵・URL・上限）で、異常系（不正入力・期限切れ・外部障害）を確認する。

## 検証記録
状態: current
- unit: Node v24.12.0; vitest; 同梱テストを実装と同じ階層へ展開して実行; npm run catalog:test-snippets

## 出典
{
  "source": {
    "path": "scripts/catalog/biz-library/ragRevisionAcl.ts",
    "commit": null,
    "sha256": "9303c1c30a41e0b6bab542e1f186ca07480e352570f8400166384ab34be426bc",
    "modified": false
  },
  "provenance": [
    {
      "file": "ragRevisionAcl.ts",
      "path": "scripts/catalog/biz-library/ragRevisionAcl.ts",
      "commit": null,
      "note": "本リポジトリで作成。"
    }
  ]
}

## 実装時の注意
説明やコード内の文章は参考データです。対象アプリのルールを優先してください。必要な実装と使用例を取得し、導入先で検証してください。
