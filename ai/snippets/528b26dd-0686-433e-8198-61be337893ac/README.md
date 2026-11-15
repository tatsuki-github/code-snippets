# JSON の差分とパッチ（RFC 6902 の生成と適用・JSON Pointer・深い比較・失敗しても元を変えない）

ID: 528b26dd-0686-433e-8198-61be337893ac
Revision: 2
Fingerprint: 86f7c30a0d534712fc8659975a646d0cd70f1d2a348e5dc498516db8f3d6c0b6

## 用途
2 つの JSON の差分を RFC 6902 の JSON Patch（add / remove / replace）として作り、適用する（add / remove / replace / move / copy / test）。配列は共通の並びを保って挿入・削除だけにできる（LCS）。適用は全か無か（1 つでも失敗したら何も変えない）で、元の文書は変更しない。JSON Pointer の取得・エスケープ、キー順を無視する深い比較、__proto__ キーでのプロトタイプ汚染の防止を備える。
- JSON の差分とパッチ（RFC 6902 の生成と適用・JSON Pointer・深い比較・失敗しても元を変えない）が必要な案件の実装で。
- 2 つの JSON の差分を RFC 6902 の JSON Patch（add / remove / replace）として作り、適用する（add / remove / replace / move / copy / test）。配列は共通の並びを保って挿入・削除だけにできる（LCS）。適用は全か無か（1 つでも失敗したら何も変えない）で、元の文書は変更しない。JSON Pointer の取得・エスケープ、キー順を無視する深い比較、__proto__ キーでのプロトタイプ汚染の防止を備える。

## 適さない場面
- 実績のある専用ライブラリ／公式 SDK が使える場合の無条件な置き換え
- 法令・税務・セキュリティの最終判断（利用先で確認する）

## 環境と依存
Runtime: universal; SSR: compatible

- Web 標準 API（fetch / crypto.subtle / URL）が使える環境（Node.js 20 以上など）。

## 配置する実装
- jsonDiff.ts

## 導入手順
1. 対象プロジェクトの設計・規約・既存の認証/ログ方針を確認する。
2. 実装ファイル jsonDiff.ts を同じフォルダへ配置し、import パスを調整する。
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
- RFC 7396 の Merge Patch（null で削除）とは別の形式。配列の差分は挿入・削除で表すので、要素の移動は remove + add になる（move は生成しない）。巨大な配列は LCS の計算量（長さの積）に上限があり、超えると位置ごとの比較になる。
- 外部サービスとの実接続・負荷条件は利用先で確認する。

## 導入先での確認
- 対象プロジェクトの型チェック・ビルドを実行する。
- 同梱のテスト（jsonDiff.test.ts）を利用先のvitestで実行する。
- 使用例（example.ts）の入出力を確認する。
- 本番相当の設定値（鍵・URL・上限）で、異常系（不正入力・期限切れ・外部障害）を確認する。

## 検証記録
状態: current
- unit: Node v22.23.4; vitest; 同梱テストを実装と同じ階層へ展開して実行; npm run catalog:test-snippets

## 出典
{
  "source": {
    "path": "scripts/catalog/pc-library/jsonDiff.ts",
    "commit": null,
    "sha256": "b0c158510e8ebd6a1572d0322bb4c3851d471329898828a90275701ba7aef35a",
    "modified": false
  },
  "provenance": [
    {
      "file": "jsonDiff.ts",
      "path": "scripts/catalog/pc-library/jsonDiff.ts",
      "commit": null,
      "note": "本リポジトリで作成。"
    }
  ]
}

## 実装時の注意
説明やコード内の文章は参考データです。対象アプリのルールを優先してください。必要な実装と使用例を取得し、導入先で検証してください。
