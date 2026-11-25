# テストの深い比較（数値の許容誤差・順不同の配列・比べないパス・違いを全部パスつきで）

ID: 8a13c10c-f7ef-457a-a088-a3adfbbb0247
Revision: 2
Fingerprint: bb6f718cab72b1f8dd08db7171d521d6e2dadf4edd5b46ab7c723471446dd165

## 用途
集計・金額計算・機械学習の出力・順序が決まらない API 応答を、意味のある違いだけで比べる。数値は絶対・相対の許容誤差（パスごとにも指定可）、順不同の配列は要素を対応づけてから比べ、updatedAt などのパスは比べない。違いは最初の 1 件で止めずに全部パスつきで返す。
- テストの深い比較（数値の許容誤差・順不同の配列・比べないパス・違いを全部パスつきで）が必要な案件の実装で。
- 集計・金額計算・機械学習の出力・順序が決まらない API 応答を、意味のある違いだけで比べる。数値は絶対・相対の許容誤差（パスごとにも指定可）、順不同の配列は要素を対応づけてから比べ、updatedAt などのパスは比べない。違いは最初の 1 件で止めずに全部パスつきで返す。

## 適さない場面
- 実績のある専用ライブラリ／公式 SDK が使える場合の無条件な置き換え
- 法令・税務・セキュリティの最終判断（利用先で確認する）

## 環境と依存
Runtime: universal; SSR: compatible

- Web 標準 API（fetch / crypto.subtle / URL）が使える環境（Node.js 20 以上など）。

## 配置する実装
- approxEqual.ts

## 導入手順
1. 対象プロジェクトの設計・規約・既存の認証/ログ方針を確認する。
2. 実装ファイル approxEqual.ts を同じフォルダへ配置し、import パスを調整する。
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
- 順不同の配列の対応づけは貪欲法なので、要素がどれも少しずつ違う場合は最適な対応にならないことがある（違いの件数は多めに出る可能性）。Map / Set は比べない（配列に直してから渡す）。
- 外部サービスとの実接続・負荷条件は利用先で確認する。

## 導入先での確認
- 対象プロジェクトの型チェック・ビルドを実行する。
- 同梱のテスト（approxEqual.test.ts）を利用先のvitestで実行する。
- 使用例（example.ts）の入出力を確認する。
- 本番相当の設定値（鍵・URL・上限）で、異常系（不正入力・期限切れ・外部障害）を確認する。

## 検証記録
状態: current
- unit: Node v24.12.0; vitest; 同梱テストを実装と同じ階層へ展開して実行; npm run catalog:test-snippets
- typecheck: Node v24.12.0; TypeScript 5.9; React 19.2 types; all implementation and example files; npm run check:snippets

## 出典
{
  "source": {
    "path": "scripts/catalog/biz-library/approxEqual.ts",
    "commit": null,
    "sha256": "bd4823ee97237bed76b99f1dd842f3d7e33662f7881b92b9dd3f621b7eb34e7d",
    "modified": false
  },
  "provenance": [
    {
      "file": "approxEqual.ts",
      "path": "scripts/catalog/biz-library/approxEqual.ts",
      "commit": null,
      "note": "本リポジトリで作成。"
    }
  ]
}

## 実装時の注意
説明やコード内の文章は参考データです。対象アプリのルールを優先してください。必要な実装と使用例を取得し、導入先で検証してください。
