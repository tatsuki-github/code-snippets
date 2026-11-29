# 体格と栄養の計算（BMI と肥満度の区分・標準体重・基礎代謝 Mifflin-St Jeor・1 日の消費エネルギー・PFC のエネルギー比と目標の g）

ID: 6f9f8254-796b-4d75-941f-e5295c6b9316
Revision: 1
Fingerprint: 0db842554be6925951a245f739aea2a01714326dab03c9ab166d8bc68a1c26f8

## 用途
身長と体重から BMI を出して日本肥満学会の区分（低体重・普通・肥満 1〜4 度）に分け、標準体重（BMI 22）、基礎代謝（Mifflin-St Jeor 式・男女）、活動係数をかけた 1 日の消費エネルギーを出す。栄養では、たんぱく質・脂質・炭水化物の g からエネルギー（4・9・4 kcal/g）と PFC 比を出し、目標 kcal と比から g を逆算する。
- 体格と栄養の計算（BMI と肥満度の区分・標準体重・基礎代謝 Mifflin-St Jeor・1 日の消費エネルギー・PFC のエネルギー比と目標の g）が必要な案件の実装で。
- 身長と体重から BMI を出して日本肥満学会の区分（低体重・普通・肥満 1〜4 度）に分け、標準体重（BMI 22）、基礎代謝（Mifflin-St Jeor 式・男女）、活動係数をかけた 1 日の消費エネルギーを出す。栄養では、たんぱく質・脂質・炭水化物の g からエネルギー（4・9・4 kcal/g）と PFC 比を出し、目標 kcal と比から g を逆算する。

## 適さない場面
- 実績のある専用ライブラリ／公式 SDK が使える場合の無条件な置き換え
- 法令・税務・セキュリティの最終判断（利用先で確認する）

## 環境と依存
Runtime: universal; SSR: compatible

- Web 標準 API（fetch / crypto.subtle / URL）が使える環境（Node.js 20 以上など）。

## 配置する実装
- bodyMetrics.ts

## 導入手順
1. 対象プロジェクトの設計・規約・既存の認証/ログ方針を確認する。
2. 実装ファイル bodyMetrics.ts を同じフォルダへ配置し、import パスを調整する。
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
- 目安の計算で、診断・治療・食事療法の指示には使わない（医療機器ではない）。基礎代謝の式はいくつもあり（日本人向けの式は別）、結果は 1 割程度ずれる。子ども・妊娠中・高齢者・アスリートには別の基準がある。個別の栄養指導は専門家に確認する。
- 外部サービスとの実接続・負荷条件は利用先で確認する。

## 導入先での確認
- 対象プロジェクトの型チェック・ビルドを実行する。
- 同梱のテスト（bodyMetrics.test.ts）を利用先のvitestで実行する。
- 使用例（example.ts）の入出力を確認する。
- 本番相当の設定値（鍵・URL・上限）で、異常系（不正入力・期限切れ・外部障害）を確認する。

## 検証記録
状態: current
- unit: Node v24.12.0; vitest; 同梱テストを実装と同じ階層へ展開して実行; npm run catalog:test-snippets
- typecheck: Node v24.12.0; TypeScript 5.9; React 19.2 types; all implementation and example files; npm run check:snippets

## 出典
{
  "source": {
    "path": "scripts/catalog/biz-library/bodyMetrics.ts",
    "commit": null,
    "sha256": "9ab0472979bc161e2198ed7506e4bde0068085b507500557de47ab0b240d7cc8",
    "modified": false
  },
  "provenance": [
    {
      "file": "bodyMetrics.ts",
      "path": "scripts/catalog/biz-library/bodyMetrics.ts",
      "commit": null,
      "note": "本リポジトリで作成。"
    }
  ]
}

## 実装時の注意
説明やコード内の文章は参考データです。対象アプリのルールを優先してください。必要な実装と使用例を取得し、導入先で検証してください。
