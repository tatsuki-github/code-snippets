# 機能フラグの評価（段階リリース・テナント別公開・緊急停止）

ID: 78b51a7e-6c47-4702-a792-cd698fba2dd4
Revision: 1
Fingerprint: 0857f0d9ca39eac1ecf837a08510f3e30f5841a4d00fba5fc4cc2b86bf9265df

## 用途
緊急停止・個別指定・属性ルール・割合配分の順でフラグを評価する。割合はハッシュで固定し、割合を増やしても入っていた人は外れない。定義の検査と評価理由付き。
- 機能フラグの評価（段階リリース・テナント別公開・緊急停止）が必要な案件の実装で。
- 緊急停止・個別指定・属性ルール・割合配分の順でフラグを評価する。割合はハッシュで固定し、割合を増やしても入っていた人は外れない。定義の検査と評価理由付き。

## 適さない場面
- 実績のある専用ライブラリ／公式 SDK が使える場合の無条件な置き換え
- 法令・税務・セキュリティの最終判断（利用先で確認する）

## 環境と依存
Runtime: universal; SSR: compatible

- Web 標準 API（fetch / crypto.subtle / URL）が使える環境（Node.js 20 以上など）。

## 配置する実装
- featureFlags.ts

## 導入手順
1. 対象プロジェクトの設計・規約・既存の認証/ログ方針を確認する。
2. 実装ファイル featureFlags.ts を同じフォルダへ配置し、import パスを調整する。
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
- フラグ定義の保存・配信（DB・Edge Config など）と管理画面は含まない。割合配分はハッシュによる近似で、統計的な実験設計は別途行う。
- 外部サービスとの実接続・負荷条件は利用先で確認する。

## 導入先での確認
- 対象プロジェクトの型チェック・ビルドを実行する。
- 同梱のテスト（featureFlags.test.ts）を利用先のvitestで実行する。
- 使用例（example.ts）の入出力を確認する。
- 本番相当の設定値（鍵・URL・上限）で、異常系（不正入力・期限切れ・外部障害）を確認する。

## 検証記録
状態: current
- unit: Node v24.12.0; vitest; 同梱テストを実装と同じ階層へ展開して実行; npm run catalog:test-snippets
- typecheck: Node v24.12.0; TypeScript 5.9; React 19.2 types; all implementation and example files; npm run check:snippets

## 出典
{
  "source": {
    "path": "scripts/catalog/biz-library/featureFlags.ts",
    "commit": null,
    "sha256": "1b7557c1cb95dd01f336303b8497a454cbe1b280423ea648bb4d0738a3086792",
    "modified": false
  },
  "provenance": [
    {
      "file": "featureFlags.ts",
      "path": "scripts/catalog/biz-library/featureFlags.ts",
      "commit": null,
      "note": "本リポジトリで作成。"
    }
  ]
}

## 実装時の注意
説明やコード内の文章は参考データです。対象アプリのルールを優先してください。必要な実装と使用例を取得し、導入先で検証してください。
