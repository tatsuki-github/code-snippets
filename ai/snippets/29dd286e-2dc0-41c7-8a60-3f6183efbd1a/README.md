# 確率的データ構造（HyperLogLog・Bloom フィルター・Count-Min・Top-K）

ID: 29dd286e-2dc0-41c7-8a60-3f6183efbd1a
Revision: 1
Fingerprint: 4ac8371b04eafca0a6f3706151132a563829ab36e0432bca591a57e4077c2543

## 用途
巨大なログ・イベントを一定のメモリで近似集計する。HyperLogLog でユニーク数、Bloom フィルターで既出の判定、Count-Min で出現回数の上限、Space-Saving で上位 k 件。どれも merge でき、MurmurHash3 は公開のテストベクトルで確認済み。
- 確率的データ構造（HyperLogLog・Bloom フィルター・Count-Min・Top-K）が必要な案件の実装で。
- 巨大なログ・イベントを一定のメモリで近似集計する。HyperLogLog でユニーク数、Bloom フィルターで既出の判定、Count-Min で出現回数の上限、Space-Saving で上位 k 件。どれも merge でき、MurmurHash3 は公開のテストベクトルで確認済み。

## 適さない場面
- 実績のある専用ライブラリ／公式 SDK が使える場合の無条件な置き換え
- 法令・税務・セキュリティの最終判断（利用先で確認する）

## 環境と依存
Runtime: universal; SSR: compatible

- Web 標準 API（fetch / crypto.subtle / URL）が使える環境（Node.js 20 以上など）。

## 配置する実装
- approxSketches.ts

## 導入手順
1. 対象プロジェクトの設計・規約・既存の認証/ログ方針を確認する。
2. 実装ファイル approxSketches.ts を同じフォルダへ配置し、import パスを調整する。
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
- 近似値であり、誤差の範囲を理解して使う。ハッシュは暗号用ではないため、攻撃者が値を選べる入力（ハッシュ衝突を狙う）には使わない。
- 外部サービスとの実接続・負荷条件は利用先で確認する。

## 導入先での確認
- 対象プロジェクトの型チェック・ビルドを実行する。
- 同梱のテスト（approxSketches.test.ts）を利用先のvitestで実行する。
- 使用例（example.ts）の入出力を確認する。
- 本番相当の設定値（鍵・URL・上限）で、異常系（不正入力・期限切れ・外部障害）を確認する。

## 検証記録
状態: current
- unit: Node v24.12.0; vitest; 同梱テストを実装と同じ階層へ展開して実行; npm run catalog:test-snippets
- typecheck: Node v24.12.0; TypeScript 5.9; React 19.2 types; all implementation and example files; npm run check:snippets

## 出典
{
  "source": {
    "path": "scripts/catalog/pc-library/approxSketches.ts",
    "commit": null,
    "sha256": "946db41effac70e13acaab6497e7c4c45d2f73de202ff37a3175ed45b8c023e1",
    "modified": false
  },
  "provenance": [
    {
      "file": "approxSketches.ts",
      "path": "scripts/catalog/pc-library/approxSketches.ts",
      "commit": null,
      "note": "本リポジトリで作成。"
    }
  ]
}

## 実装時の注意
説明やコード内の文章は参考データです。対象アプリのルールを優先してください。必要な実装と使用例を取得し、導入先で検証してください。
