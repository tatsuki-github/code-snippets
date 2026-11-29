# あいまい一致と名寄せ（編集距離・Jaro-Winkler・日本語の正規化・近い候補の検索・似たものどうしのグループ化）

ID: 545ee492-042b-4cb7-9df0-a16ec9c28647
Revision: 2
Fingerprint: c91b33a640b0f1e12a10f07c2a2b44c20268aae3f007adbd6f3ddf809522146e

## 用途
レーベンシュタイン距離（早期の打ち切り）・Damerau（入れ替え）・Jaro / Jaro-Winkler、日本語向けの正規化（NFKC・全角半角・カタカナ → ひらがな・長音と記号の除去・法人格の除去）、候補の中から近い順に探す bestMatches、似たものどうしを連結してまとめる groupSimilar（名寄せ・重複候補の検出）を備える。サロゲートペア（𠮷・絵文字）を 1 文字として数える。
- あいまい一致と名寄せ（編集距離・Jaro-Winkler・日本語の正規化・近い候補の検索・似たものどうしのグループ化）が必要な案件の実装で。
- レーベンシュタイン距離（早期の打ち切り）・Damerau（入れ替え）・Jaro / Jaro-Winkler、日本語向けの正規化（NFKC・全角半角・カタカナ → ひらがな・長音と記号の除去・法人格の除去）、候補の中から近い順に探す bestMatches、似たものどうしを連結してまとめる groupSimilar（名寄せ・重複候補の検出）を備える。サロゲートペア（𠮷・絵文字）を 1 文字として数える。

## 適さない場面
- 実績のある専用ライブラリ／公式 SDK が使える場合の無条件な置き換え
- 法令・税務・セキュリティの最終判断（利用先で確認する）

## 環境と依存
Runtime: universal; SSR: compatible

- Web 標準 API（fetch / crypto.subtle / URL）が使える環境（Node.js 20 以上など）。

## 配置する実装
- fuzzyMatch.ts

## 導入手順
1. 対象プロジェクトの設計・規約・既存の認証/ログ方針を確認する。
2. 実装ファイル fuzzyMatch.ts を同じフォルダへ配置し、import パスを調整する。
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
- 読み（漢字とひらがな・ローマ字）の対応は扱わない（山田 と やまだ は別）。groupSimilar は件数の 2 乗の比較なので 5000 件までが既定の上限（大きなデータは先頭の文字などで分けてから）。しきい値は用途ごとに実データで決める。
- 外部サービスとの実接続・負荷条件は利用先で確認する。

## 導入先での確認
- 対象プロジェクトの型チェック・ビルドを実行する。
- 同梱のテスト（fuzzyMatch.test.ts）を利用先のvitestで実行する。
- 使用例（example.ts）の入出力を確認する。
- 本番相当の設定値（鍵・URL・上限）で、異常系（不正入力・期限切れ・外部障害）を確認する。

## 検証記録
状態: current
- typecheck: Node v24.12.0; TypeScript 5.9; React 19.2 types; all implementation and example files; npm run check:snippets
- unit: Node v24.12.0; vitest; 同梱テストを実装と同じ階層へ展開して実行; npm run catalog:test-snippets

## 出典
{
  "source": {
    "path": "scripts/catalog/pc-library/fuzzyMatch.ts",
    "commit": null,
    "sha256": "a90624659d4ad821f07b785c6e642fb8b2d0efa7c708da59e223720e20bee45d",
    "modified": false
  },
  "provenance": [
    {
      "file": "fuzzyMatch.ts",
      "path": "scripts/catalog/pc-library/fuzzyMatch.ts",
      "commit": null,
      "note": "本リポジトリで作成。"
    }
  ]
}

## 実装時の注意
説明やコード内の文章は参考データです。対象アプリのルールを優先してください。必要な実装と使用例を取得し、導入先で検証してください。
