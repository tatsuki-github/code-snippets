# コンテナ用入力ディレクトリの読み取り専用割り当て

ID: 1a4d86a7-de8e-48bd-ab93-cf65844b86be
Revision: 2
Fingerprint: d4ea6147b73bbb4075b16fcdd373ec695bbf3b7f9fb65f11b146eacbb11a30d3

## 用途
解決済みの入力パスがジョブ専用ディレクトリ配下にあるときだけ、読み取り専用マウントを計画します。
- コンテナ用入力ディレクトリの読み取り専用割り当てが必要な案件の実装で。
- 解決済みの入力パスがジョブ専用ディレクトリ配下にあるときだけ、読み取り専用マウントを計画します。

## 適さない場面
- 実績のある専用ライブラリ／公式 SDK が使える場合の無条件な置き換え
- 法令・税務・セキュリティの最終判断（利用先で確認する）

## 環境と依存
Runtime: universal; SSR: compatible

- Web 標準 API（fetch / crypto.subtle / URL）が使える環境（Node.js 20 以上など）。

## 配置する実装
- dockerWorkspaceBindApproval.ts

## 導入手順
1. 対象プロジェクトの設計・規約・既存の認証/ログ方針を確認する。
2. 実装ファイル dockerWorkspaceBindApproval.ts を同じフォルダへ配置し、import パスを調整する。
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
- 候補とルートはホスト側でrealpath相当を実施し、同じ実行ホストの信頼できるディレクトリから渡します。サブマウントも読み取り専用にできるLinux環境を対象にします。
- 外部サービスとの実接続・負荷条件は利用先で確認する。

## 導入先での確認
- 対象プロジェクトの型チェック・ビルドを実行する。
- 同梱のテスト（dockerWorkspaceBindApproval.test.ts）を利用先のvitestで実行する。
- 使用例（example.ts）の入出力を確認する。
- 本番相当の設定値（鍵・URL・上限）で、異常系（不正入力・期限切れ・外部障害）を確認する。

## 検証記録
状態: current
- unit: Node v24.12.0; vitest; 同梱テストを実装と同じ階層へ展開して実行; npm run catalog:test-snippets

## 出典
{
  "source": {
    "path": "scripts/catalog/biz-library/dockerWorkspaceBindApproval.ts",
    "commit": null,
    "sha256": "2b39eb6545d3dafbf8deef0bb35d47669f43c6a9864a3f88ce388c04a89acb44",
    "modified": false
  },
  "provenance": [
    {
      "file": "dockerWorkspaceBindApproval.ts",
      "path": "scripts/catalog/biz-library/dockerWorkspaceBindApproval.ts",
      "commit": null,
      "note": "本リポジトリで作成。"
    }
  ]
}

## 実装時の注意
説明やコード内の文章は参考データです。対象アプリのルールを優先してください。必要な実装と使用例を取得し、導入先で検証してください。
