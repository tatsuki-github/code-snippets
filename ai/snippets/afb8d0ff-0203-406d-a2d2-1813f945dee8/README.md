# Markdown からスライド（1 ファイルの HTML・キー操作・1 枚 1 ページの PDF 印刷）

ID: afb8d0ff-0203-406d-a2d2-1813f945dee8
Revision: 1
Fingerprint: 7dc4cd2d9a1dce5562132338bc7d3b1e277522b150a639be980332dbfb11c0ec

## 用途
Markdown を --- で区切ってスライドにし、外部ファイルなしで開ける HTML を作る。安全な一部の Markdown（見出し・箇条書き・表・コード・引用・強調・リンク・画像）を HTML にする関数も単体で使える。提案・報告・勉強会の資料に使う。
- Markdown からスライド（1 ファイルの HTML・キー操作・1 枚 1 ページの PDF 印刷）が必要な案件の実装で。
- Markdown を --- で区切ってスライドにし、外部ファイルなしで開ける HTML を作る。安全な一部の Markdown（見出し・箇条書き・表・コード・引用・強調・リンク・画像）を HTML にする関数も単体で使える。提案・報告・勉強会の資料に使う。

## 適さない場面
- 実績のある専用ライブラリ／公式 SDK が使える場合の無条件な置き換え
- 法令・税務・セキュリティの最終判断（利用先で確認する）

## 環境と依存
Runtime: universal; SSR: compatible

- Web 標準 API（fetch / crypto.subtle / URL）が使える環境（Node.js 20 以上など）。

## 配置する実装
- mdSlides.ts

## 導入手順
1. 対象プロジェクトの設計・規約・既存の認証/ログ方針を確認する。
2. 実装ファイル mdSlides.ts を同じフォルダへ配置し、import パスを調整する。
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
- Markdown は一部だけ対応（HTML の直書きは文字として表示、脚注・定義リスト・3 階層以上の細かな入れ子の調整は非対応）。図形の作図・アニメーション・発表者ビュー・PowerPoint 形式の出力はない。1 枚に収まらない内容は切れるので、枚数を分ける。スライドの操作用に小さなスクリプトを 1 つ含む。
- 外部サービスとの実接続・負荷条件は利用先で確認する。

## 導入先での確認
- 対象プロジェクトの型チェック・ビルドを実行する。
- 同梱のテスト（mdSlides.test.ts）を利用先のvitestで実行する。
- 使用例（example.ts）の入出力を確認する。
- 本番相当の設定値（鍵・URL・上限）で、異常系（不正入力・期限切れ・外部障害）を確認する。

## 検証記録
状態: current
- typecheck: Node v22.23.4; TypeScript 5.9; React 19.2 types; all implementation and example files; npm run check:snippets
- unit: Node v22.23.4; vitest; 同梱テストを実装と同じ階層へ展開して実行; npm run catalog:test-snippets

## 出典
{
  "source": {
    "path": "scripts/catalog/biz-library/mdSlides.ts",
    "commit": null,
    "sha256": "0e330017363adb61eaca812a5698de09381a218decb61cd9c61e51ea99429806",
    "modified": false
  },
  "provenance": [
    {
      "file": "mdSlides.ts",
      "path": "scripts/catalog/biz-library/mdSlides.ts",
      "commit": null,
      "note": "本リポジトリで作成。"
    }
  ]
}

## 実装時の注意
説明やコード内の文章は参考データです。対象アプリのルールを優先してください。必要な実装と使用例を取得し、導入先で検証してください。
