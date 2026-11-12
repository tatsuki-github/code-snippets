# 脆弱性の深刻度 CVSS v3.1 基本評価値の計算（ベクター文字列の検証つき）

ID: 779d1cd6-2b51-40d1-8fd8-0bca15d9ad98
Revision: 1
Fingerprint: 61cd2021b870cc04c15e64c978bc2f3b98a21b412318850c4ad44652ca244082

## 用途
CVSS:3.1（3.0 も）のベクター文字列を検証して読み、仕様どおりの式と 3.1 の Roundup で基本評価値を求め、深刻度（None/Low/Medium/High/Critical）に分ける純粋関数。
- 脆弱性の深刻度 CVSS v3.1 基本評価値の計算（ベクター文字列の検証つき）が必要な案件の実装で。
- CVSS:3.1（3.0 も）のベクター文字列を検証して読み、仕様どおりの式と 3.1 の Roundup で基本評価値を求め、深刻度（None/Low/Medium/High/Critical）に分ける純粋関数。

## 適さない場面
- 実績のある専用ライブラリ／公式 SDK が使える場合の無条件な置き換え
- 法令・税務・セキュリティの最終判断（利用先で確認する）

## 環境と依存
Runtime: universal; SSR: compatible

- Web 標準 API（fetch / crypto.subtle / URL）が使える環境（Node.js 20 以上など）。

## 配置する実装
- cvss.ts

## 導入手順
1. 対象プロジェクトの設計・規約・既存の認証/ログ方針を確認する。
2. 実装ファイル cvss.ts を同じフォルダへ配置し、import パスを調整する。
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
- 基本評価値のみ（時間的評価・環境評価は含まない。環境固有の優先度は資産の重要度・外部公開の有無と組み合わせて呼び出し側で決める）。v2 と v4.0 のベクターは式が違うため例外にする。ベンダー提供のスコアと食い違ったら、ベクターが同じか確認する（NVD は版ごとに複数のスコアを持つ）。深刻度の期限（SLA）は組織の方針で、この部品は決めない。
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
    "path": "scripts/catalog/biz-library/cvss.ts",
    "commit": null,
    "sha256": "6726dd359316ffca59efc4afef3a71cf61ad2672f2925b77ce4c6071ad96e946",
    "modified": false
  },
  "provenance": [
    {
      "file": "cvss.ts",
      "path": "scripts/catalog/biz-library/cvss.ts",
      "commit": null,
      "note": "本リポジトリで作成。"
    }
  ]
}

## 実装時の注意
説明やコード内の文章は参考データです。対象アプリのルールを優先してください。必要な実装と使用例を取得し、導入先で検証してください。
