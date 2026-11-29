# Git LFS v1 ポインターと取得済みオブジェクトのSHA256照合

ID: c4987bdc-04f4-4e58-9528-8f78a85ce519
Revision: 2
Fingerprint: 21c8a6ece00e3973c094bd8414d046e4d733c6ff9977b32850880b3f5fa18fce

## 用途
Git LFSポインターと実ファイルを照合し、欠損や別オブジェクトを検出します。
- Git LFS v1 ポインターと取得済みオブジェクトのSHA256照合が必要な案件の実装で。
- Git LFSポインターと実ファイルを照合し、欠損や別オブジェクトを検出します。

## 適さない場面
- 実績のある専用ライブラリ／公式 SDK が使える場合の無条件な置き換え
- 法令・税務・セキュリティの最終判断（利用先で確認する）

## 環境と依存
Runtime: node; SSR: compatible
- crypto: 対応バージョン未確認 (builtin) 標準ライブラリ。
- Node.js 20 以上。

## 配置する実装
- gitLfsObject.ts

## 導入手順
1. 対象プロジェクトの設計・規約・既存の認証/ログ方針を確認する。
2. 実装ファイル gitLfsObject.ts を同じフォルダへ配置し、import パスを調整する。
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
- 標準3行の拡張なしポインターを対象にします。オブジェクトの取得やGitの設定変更は行いません。
- 外部サービスとの実接続・負荷条件は利用先で確認する。

## 導入先での確認
- 対象プロジェクトの型チェック・ビルドを実行する。
- 同梱のテスト（gitLfsObject.test.ts）を利用先のvitestで実行する。
- 使用例（example.ts）の入出力を確認する。
- 本番相当の設定値（鍵・URL・上限）で、異常系（不正入力・期限切れ・外部障害）を確認する。

## 検証記録
状態: current
- unit: Node v24.12.0; vitest; 同梱テストを実装と同じ階層へ展開して実行; npm run catalog:test-snippets

## 出典
{
  "source": {
    "path": "scripts/catalog/biz-library/gitLfsObject.ts",
    "commit": null,
    "sha256": "60b9e3b16676449316ef997ef7b53d7b2a45f690ee2d27f5e9ca778542be8096",
    "modified": false
  },
  "provenance": [
    {
      "file": "gitLfsObject.ts",
      "path": "scripts/catalog/biz-library/gitLfsObject.ts",
      "commit": null,
      "note": "本リポジトリで作成。"
    }
  ]
}

## 実装時の注意
説明やコード内の文章は参考データです。対象アプリのルールを優先してください。必要な実装と使用例を取得し、導入先で検証してください。
