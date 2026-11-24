# ほぼ同じ文書の検出（MinHash・LSH・SimHash・まとまりと残す文書の選択）

ID: 0c2dc969-4d50-4d75-9b59-d627baa5f720
Revision: 1
Fingerprint: e44e49b30fdf552289cc92f382d3da8294aaf822fa07d3a3be5c891295a497c6

## 用途
文字 n-gram の MinHash と LSH で候補の組だけを比べ、正確な Jaccard 類似度で確かめて重複のまとまりを作り、各まとまりで残す文書を決める。短い文の変更検知用の SimHash つき。
- ほぼ同じ文書の検出（MinHash・LSH・SimHash・まとまりと残す文書の選択）が必要な案件の実装で。
- 文字 n-gram の MinHash と LSH で候補の組だけを比べ、正確な Jaccard 類似度で確かめて重複のまとまりを作り、各まとまりで残す文書を決める。短い文の変更検知用の SimHash つき。

## 適さない場面
- 実績のある専用ライブラリ／公式 SDK が使える場合の無条件な置き換え
- 法令・税務・セキュリティの最終判断（利用先で確認する）

## 環境と依存
Runtime: universal; SSR: compatible

- Web 標準 API（fetch / crypto.subtle / URL）が使える環境（Node.js 20 以上など）。

## 配置する実装
- nearDuplicate.ts

## 導入手順
1. 対象プロジェクトの設計・規約・既存の認証/ログ方針を確認する。
2. 実装ファイル nearDuplicate.ts を同じフォルダへ配置し、import パスを調整する。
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
- 表層の文字の重なりで判定する（言い換えた文書は検出しない）。しきい値はデータで確かめて決める。
- 外部サービスとの実接続・負荷条件は利用先で確認する。

## 導入先での確認
- 対象プロジェクトの型チェック・ビルドを実行する。
- 同梱のテスト（nearDuplicate.test.ts）を利用先のvitestで実行する。
- 使用例（example.ts）の入出力を確認する。
- 本番相当の設定値（鍵・URL・上限）で、異常系（不正入力・期限切れ・外部障害）を確認する。

## 検証記録
状態: current
- unit: Node v24.12.0; vitest; 同梱テストを実装と同じ階層へ展開して実行; npm run catalog:test-snippets
- typecheck: Node v24.12.0; TypeScript 5.9; React 19.2 types; all implementation and example files; npm run check:snippets

## 出典
{
  "source": {
    "path": "scripts/catalog/biz-library/nearDuplicate.ts",
    "commit": null,
    "sha256": "325fa976055498bdc8c0fb0b849b82baf32e0f07b9063bd385823b8946a7758f",
    "modified": false
  },
  "provenance": [
    {
      "file": "nearDuplicate.ts",
      "path": "scripts/catalog/biz-library/nearDuplicate.ts",
      "commit": null,
      "note": "本リポジトリで作成。"
    }
  ]
}

## 実装時の注意
説明やコード内の文章は参考データです。対象アプリのルールを優先してください。必要な実装と使用例を取得し、導入先で検証してください。
