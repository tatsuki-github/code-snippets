# マルチテナントのリポジトリ層と論理削除

ID: df25e3df-962d-4bf4-adf5-c339e89ead7a
Revision: 1
Fingerprint: 166a0455126233ec47e91ec483cfa5eda3181f5208660f9d10cdfe0acda3bc5a

## 用途
tenantId を全クエリに強制、入力による tenantId 書き換えの拒否、他社データは not_found、論理削除（復元・完全削除）。PostgreSQL RLS の例付き。
- マルチテナントのリポジトリ層と論理削除が必要な案件の実装で。
- tenantId を全クエリに強制、入力による tenantId 書き換えの拒否、他社データは not_found、論理削除（復元・完全削除）。PostgreSQL RLS の例付き。

## 適さない場面
- 実績のある専用ライブラリ／公式 SDK が使える場合の無条件な置き換え
- 法令・税務・セキュリティの最終判断（利用先で確認する）

## 環境と依存
Runtime: universal; SSR: compatible

- Web 標準 API（fetch / crypto.subtle / URL）が使える環境（Node.js 20 以上など）。

## 配置する実装
- multiTenant.ts

## 導入手順
1. 対象プロジェクトの設計・規約・既存の認証/ログ方針を確認する。
2. 実装ファイル multiTenant.ts を同じフォルダへ配置し、import パスを調整する。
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
- tenantId は認証情報から決め、リクエスト本文の値を使わない。アプリ層の強制に加え、DB の行レベルセキュリティでの二重防御を推奨。Adapter は利用先の DB に合わせて実装する。
- 外部サービスとの実接続・負荷条件は利用先で確認する。

## 導入先での確認
- 対象プロジェクトの型チェック・ビルドを実行する。
- 使用例（example.ts）の入出力を確認する。
- 本番相当の設定値（鍵・URL・上限）で、異常系（不正入力・期限切れ・外部障害）を確認する。

## 検証記録
状態: current
- typecheck: Node v22.23.4; TypeScript 5.9; React 19.2 types; all implementation and example files; npm run check:snippets

## 出典
{
  "source": {
    "path": "scripts/catalog/biz-library/multiTenant.ts",
    "commit": null,
    "sha256": "26fa22c4fd4798b025cf8c5ca5b7cc0e5f5a805377125790254c2ef7a64fc703",
    "modified": false
  },
  "provenance": [
    {
      "file": "multiTenant.ts",
      "path": "scripts/catalog/biz-library/multiTenant.ts",
      "commit": null,
      "note": "本リポジトリで作成。"
    }
  ]
}

## 実装時の注意
説明やコード内の文章は参考データです。対象アプリのルールを優先してください。必要な実装と使用例を取得し、導入先で検証してください。
