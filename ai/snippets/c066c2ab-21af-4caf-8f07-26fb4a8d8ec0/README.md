# 仕入税額控除の判定（インボイス・少額特例・帳簿のみの特例・経過措置の割合を理由つきで）

ID: c066c2ab-21af-4caf-8f07-26fb4a8d8ec0
Revision: 2
Fingerprint: d60f913d82f0e98375d4e485df3774ac55acec118d2ea50b1d74fbd329632bd2

## 用途
経費・仕入 1 件ごとに、取引日・税込金額・税率・登録番号・書類の保存・種類（公共交通機関・自動販売機・出張旅費・通勤手当・回収される入場券）から、消費税の控除の根拠（適格請求書・少額特例・帳簿のみ・経過措置・区分記載請求書・非課税・不可）と控除できる割合・税額を理由と必要な記載つきで返す。登録番号は取引日に有効かを registry 関数で確認（登録日・失効日の境界。まだ照会していない番号は undefined を返すと暫定の適格＋unverified になり、未登録の null と区別できる）。経過措置の割合は取引日で 80/70/50/30% の表から引き、集計では同じ割合の税額を合算してから切り捨て、控除対象外の税額（費用に含める分）も返す。
- 仕入税額控除の判定（インボイス・少額特例・帳簿のみの特例・経過措置の割合を理由つきで）が必要な案件の実装で。
- 経費・仕入 1 件ごとに、取引日・税込金額・税率・登録番号・書類の保存・種類（公共交通機関・自動販売機・出張旅費・通勤手当・回収される入場券）から、消費税の控除の根拠（適格請求書・少額特例・帳簿のみ・経過措置・区分記載請求書・非課税・不可）と控除できる割合・税額を理由と必要な記載つきで返す。登録番号は取引日に有効かを registry 関数で確認（登録日・失効日の境界。まだ照会していない番号は undefined を返すと暫定の適格＋unverified になり、未登録の null と区別できる）。経過措置の割合は取引日で 80/70/50/30% の表から引き、集計では同じ割合の税額を合算してから切り捨て、控除対象外の税額（費用に含める分）も返す。

## 適さない場面
- 実績のある専用ライブラリ／公式 SDK が使える場合の無条件な置き換え
- 法令・税務・セキュリティの最終判断（利用先で確認する）

## 環境と依存
Runtime: universal; SSR: compatible

- Web 標準 API（fetch / crypto.subtle / URL）が使える環境（Node.js 20 以上など）。

## 配置する実装
- invoiceDeduction.ts
- invoiceNumber.ts

## 導入手順
1. 対象プロジェクトの設計・規約・既存の認証/ログ方針を確認する。
2. 実装ファイル invoiceDeduction.ts、invoiceNumber.ts を同じフォルダへ配置し、import パスを調整する。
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
- 経過措置の割合表（70%・50%・30% への改正）と少額特例の期限は報道・解説に基づく既定値で、取引日・事業者の区分によって変わる。必ず国税庁の最新資料・税理士に確認し、表は ctx.transitional / smallAmountUntil で差し替える。登録の実在確認（国税庁の公表サイト／Web-API）は呼び出し側の registry。税額を書類の記載と合わせたいときは taxShown を渡す。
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
    "path": "scripts/catalog/biz-library/invoiceDeduction.ts",
    "commit": null,
    "sha256": "89d4a4e812edddb360d23fafacbfd4aab286c7b2a334a846924d230cb8f991bd",
    "modified": false
  },
  "provenance": [
    {
      "file": "invoiceDeduction.ts",
      "path": "scripts/catalog/biz-library/invoiceDeduction.ts",
      "commit": null,
      "note": "本リポジトリで作成。"
    },
    {
      "file": "invoiceNumber.ts",
      "path": "scripts/catalog/biz-library/invoiceNumber.ts",
      "commit": null,
      "note": "本リポジトリで作成。"
    }
  ]
}

## 実装時の注意
説明やコード内の文章は参考データです。対象アプリのルールを優先してください。必要な実装と使用例を取得し、導入先で検証してください。
