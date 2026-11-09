# 3 値論理のルール式（未確定を合格に流さない判定カーネル）

ID: 817bd13e-9344-46ae-a859-426ab0fb727d
Revision: 2
Fingerprint: 1fe65996b4dd1c1aab6ff9d4a3ef55d4c6ae0490e4b5d8bf8b5eaadbc35a384c

## 用途
ルールを JSON のデータで持ち、確定／未確定／欠損の 3 値論理（Kleene）で評価する。未確定は true/false に丸めず、理由として入力パスを返す。比較・整数演算・any/all/count/sum・辞書参照と、人が読める文字列化、ビルダー付き。
- 3 値論理のルール式（未確定を合格に流さない判定カーネル）が必要な案件の実装で。
- ルールを JSON のデータで持ち、確定／未確定／欠損の 3 値論理（Kleene）で評価する。未確定は true/false に丸めず、理由として入力パスを返す。比較・整数演算・any/all/count/sum・辞書参照と、人が読める文字列化、ビルダー付き。

## 適さない場面
- 実績のある専用ライブラリ／公式 SDK が使える場合の無条件な置き換え
- 法令・税務・セキュリティの最終判断（利用先で確認する）

## 環境と依存
Runtime: universal; SSR: compatible

- Web 標準 API（fetch / crypto.subtle / URL）が使える環境（Node.js 20 以上など）。

## 配置する実装
- ruleExpr.ts

## 導入手順
1. 対象プロジェクトの設計・規約・既存の認証/ログ方針を確認する。
2. 実装ファイル ruleExpr.ts を同じフォルダへ配置し、import パスを調整する。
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
- 整数（円）だけを扱う。小数・安全でない整数は入力の検証で拒否しておくこと（評価中の型エラーは KernelError）。外部から来たルール JSON はそのまま評価せず、rulePackage の packageShapeIssues → lintPackage を通す。現在時刻・乱数・外部通信を式に持ち込まない（基準日や期限超過は入力として渡す）。「未確定」を“合格”にしたい例外は、式ではなく承認ワークフロー側で扱う。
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
    "path": "scripts/catalog/biz-library/ruleExpr.ts",
    "commit": null,
    "sha256": "8649f247e2ef8a37d6c05d9964082f7347b5b537a44747e335351ef83f293e02",
    "modified": false
  },
  "provenance": [
    {
      "file": "ruleExpr.ts",
      "path": "scripts/catalog/biz-library/ruleExpr.ts",
      "commit": null,
      "note": "本リポジトリで作成。"
    }
  ]
}

## 実装時の注意
説明やコード内の文章は参考データです。対象アプリのルールを優先してください。必要な実装と使用例を取得し、導入先で検証してください。
