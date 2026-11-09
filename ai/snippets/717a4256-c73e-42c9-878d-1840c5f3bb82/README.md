# multiTenant 用の SQLite アダプター（node:sqlite）

ID: 717a4256-c73e-42c9-878d-1840c5f3bb82
Revision: 2
Fingerprint: 0f27397c4832744ba4c32513f24de144d96777d8c9307565cc8b0ac188b77f59

## 用途
multiTenant の Adapter を node:sqlite で実装する。キーと列名の対応を宣言するだけで、テナント条件つきの検索・登録・更新・削除ができる（null 条件は IS NULL）。
- multiTenant 用の SQLite アダプター（node:sqlite）が必要な案件の実装で。
- multiTenant の Adapter を node:sqlite で実装する。キーと列名の対応を宣言するだけで、テナント条件つきの検索・登録・更新・削除ができる（null 条件は IS NULL）。

## 適さない場面
- 実績のある専用ライブラリ／公式 SDK が使える場合の無条件な置き換え
- 法令・税務・セキュリティの最終判断（利用先で確認する）

## 環境と依存
Runtime: node; SSR: compatible
- sqlite: 対応バージョン未確認 (builtin) 標準ライブラリ。
- Node.js 22.13 以上（node:sqlite を使用）。@types/node も node:sqlite の型を含む版を使う。

## 配置する実装
- sqliteTenantAdapter.ts
- multiTenant.ts

## 導入手順
1. 対象プロジェクトの設計・規約・既存の認証/ログ方針を確認する。
2. 実装ファイル sqliteTenantAdapter.ts、multiTenant.ts を同じフォルダへ配置し、import パスを調整する。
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
- 識別子（テーブル名・列名）は宣言した固定値のみ、値は常にプレースホルダー。複数の文を 1 つのトランザクションにする処理は await を挟めないため、transaction() の中で直接 SQL を書き、テナント条件を自分で付ける。
- 外部サービスとの実接続・負荷条件は利用先で確認する。

## 導入先での確認
- 対象プロジェクトの型チェック・ビルドを実行する。
- 使用例（example.ts）の入出力を確認する。
- 本番相当の設定値（鍵・URL・上限）で、異常系（不正入力・期限切れ・外部障害）を確認する。

## 検証記録
状態: current
- typecheck: Node v24.12.0; TypeScript 5.9; React 19.2 types; all implementation and example files; npm run check:snippets

## 出典
{
  "source": {
    "path": "scripts/catalog/biz-library/sqliteTenantAdapter.ts",
    "commit": null,
    "sha256": "0a335764fef25cd62004787412200cac5fa8c93a93dd85b1cb304d46f41f8d9d",
    "modified": false
  },
  "provenance": [
    {
      "file": "sqliteTenantAdapter.ts",
      "path": "scripts/catalog/biz-library/sqliteTenantAdapter.ts",
      "commit": null,
      "note": "本リポジトリで作成。"
    },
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
