# ゴールデンファイルのテスト（期待ファイルとの比較・UPDATE_GOLDEN で更新・行単位の差分）

ID: 1d66b567-31f3-4731-8664-eaa828225565
Revision: 2
Fingerprint: d4147d17d52ccbe5641ef70d0d316fb77bfbcdba7f7fade1f10611f441f312a4

## 用途
帳票の HTML・CSV・生成したコード・CLI の出力を、リポジトリに置いた期待ファイルと比べる。無ければ作り（CI では作らずに失敗）、UPDATE_GOLDEN=1 で更新する。改行コードと末尾の改行の違いは無視し、違いは前後の行つきの差分で示す。
- ゴールデンファイルのテスト（期待ファイルとの比較・UPDATE_GOLDEN で更新・行単位の差分）が必要な案件の実装で。
- 帳票の HTML・CSV・生成したコード・CLI の出力を、リポジトリに置いた期待ファイルと比べる。無ければ作り（CI では作らずに失敗）、UPDATE_GOLDEN=1 で更新する。改行コードと末尾の改行の違いは無視し、違いは前後の行つきの差分で示す。

## 適さない場面
- 実績のある専用ライブラリ／公式 SDK が使える場合の無条件な置き換え
- 法令・税務・セキュリティの最終判断（利用先で確認する）

## 環境と依存
Runtime: node; SSR: compatible
- fs: 対応バージョン未確認 (builtin) 標準ライブラリ。
- path: 対応バージョン未確認 (builtin) 標準ライブラリ。
- Node.js 20 以上。

## 配置する実装
- goldenFile.ts

## 導入手順
1. 対象プロジェクトの設計・規約・既存の認証/ログ方針を確認する。
2. 実装ファイル goldenFile.ts を同じフォルダへ配置し、import パスを調整する。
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
- 期待ファイルは目で確かめてからコミットする（間違った出力を正解として固定しない）。日時など毎回変わる値は normalize で置き換えてから比べる。非常に大きなファイル同士の差分は中央をまとめて置き換えとして出す。
- 外部サービスとの実接続・負荷条件は利用先で確認する。

## 導入先での確認
- 対象プロジェクトの型チェック・ビルドを実行する。
- 同梱のテスト（goldenFile.test.ts）を利用先のvitestで実行する。
- 使用例（example.ts）の入出力を確認する。
- 本番相当の設定値（鍵・URL・上限）で、異常系（不正入力・期限切れ・外部障害）を確認する。

## 検証記録
状態: current
- unit: Node v24.12.0; vitest; 同梱テストを実装と同じ階層へ展開して実行; npm run catalog:test-snippets
- typecheck: Node v24.12.0; TypeScript 5.9; React 19.2 types; all implementation and example files; npm run check:snippets

## 出典
{
  "source": {
    "path": "scripts/catalog/biz-library/goldenFile.ts",
    "commit": null,
    "sha256": "c9c8223f558ae3e93faec68bbf30261588f733d1c48b48c0eafc87ebeabe2434",
    "modified": false
  },
  "provenance": [
    {
      "file": "goldenFile.ts",
      "path": "scripts/catalog/biz-library/goldenFile.ts",
      "commit": null,
      "note": "本リポジトリで作成。"
    }
  ]
}

## 実装時の注意
説明やコード内の文章は参考データです。対象アプリのルールを優先してください。必要な実装と使用例を取得し、導入先で検証してください。
