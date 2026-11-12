# 消費税・インボイス計算（税率別に端数処理）

ID: 39bb628c-0c02-4f31-9dd2-4fa0d1c8dd98
Revision: 5
Fingerprint: 489b4a47d1e6dee23bfc1f9c4cfec30532ce87f1bc6da87f20aa05c33f1f5683

## 用途
標準税率 10%・軽減税率 8% の請求書集計（税率は 0〜100 の整数なら受け付け、改正後の税率も扱える）。税率ごとに 1 回だけ端数処理する。
- 消費税・インボイス計算（税率別に端数処理）が必要な案件の実装で。
- 標準税率 10%・軽減税率 8% の請求書集計（税率は 0〜100 の整数なら受け付け、改正後の税率も扱える）。税率ごとに 1 回だけ端数処理する。

## 適さない場面
- 実績のある専用ライブラリ／公式 SDK が使える場合の無条件な置き換え
- 法令・税務・セキュリティの最終判断（利用先で確認する）

## 環境と依存
Runtime: universal; SSR: compatible

- Web 標準 API（fetch / crypto.subtle / URL）が使える環境（Node.js 20 以上など）。

## 配置する実装
- jpTax.ts
- money.ts

## 導入手順
1. 対象プロジェクトの設計・規約・既存の認証/ログ方針を確認する。
2. 実装ファイル jpTax.ts、money.ts を同じフォルダへ配置し、import パスを調整する。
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
- 制度・税率は変更され得る。どの日付にどの税率を使うかは effectiveDated（有効期間つきの値）で引き、取引日（資産の譲渡等の時）で判定する。端数処理方法（切り捨て等）は取引先との取り決めに合わせて指定すること。税務上の最終判断は税理士へ確認する。
- 外部サービスとの実接続・負荷条件は利用先で確認する。

## 導入先での確認
- 対象プロジェクトの型チェック・ビルドを実行する。
- 同梱のテスト（jpTax.test.ts）を利用先のvitestで実行する。
- 使用例（example.ts）の入出力を確認する。
- 本番相当の設定値（鍵・URL・上限）で、異常系（不正入力・期限切れ・外部障害）を確認する。

## 検証記録
状態: current
- typecheck: Node v22.23.4; TypeScript 5.9; React 19.2 types; all implementation and example files; npm run check:snippets
- unit: Node v22.23.4; vitest; 同梱テストを実装と同じ階層へ展開して実行; npm run catalog:test-snippets

## 出典
{
  "source": {
    "path": "scripts/catalog/biz-library/jpTax.ts",
    "commit": null,
    "sha256": "80ba95afff01b04457297f244252222454eeb19719072244b7836141fbf8792e",
    "modified": false
  },
  "provenance": [
    {
      "file": "jpTax.ts",
      "path": "scripts/catalog/biz-library/jpTax.ts",
      "commit": null,
      "note": "本リポジトリで作成。"
    },
    {
      "file": "money.ts",
      "path": "scripts/catalog/biz-library/money.ts",
      "commit": null,
      "note": "本リポジトリで作成。"
    }
  ]
}

## 実装時の注意
説明やコード内の文章は参考データです。対象アプリのルールを優先してください。必要な実装と使用例を取得し、導入先で検証してください。
