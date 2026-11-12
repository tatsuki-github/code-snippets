# Excel（.xlsx）の書き出し（ライブラリ不要・複数シート・見出し固定・金額/日付の書式）

ID: 5339c3e1-50aa-4989-8631-5820e82ec023
Revision: 2
Fingerprint: 60adb6a24e3ff8157300844bd5a9d0c63e4247e00806b0de7703b8107628f905

## 用途
行列やオブジェクトの配列から .xlsx を作る。見出し行の太字と固定、列幅、数値・円・パーセント・日付の書式に対応し、文字列は必ず文字列セルにする（数式として実行されない・先頭の 0 が残る）。一覧や帳票のダウンロードに使う。
- Excel（.xlsx）の書き出し（ライブラリ不要・複数シート・見出し固定・金額/日付の書式）が必要な案件の実装で。
- 行列やオブジェクトの配列から .xlsx を作る。見出し行の太字と固定、列幅、数値・円・パーセント・日付の書式に対応し、文字列は必ず文字列セルにする（数式として実行されない・先頭の 0 が残る）。一覧や帳票のダウンロードに使う。

## 適さない場面
- 実績のある専用ライブラリ／公式 SDK が使える場合の無条件な置き換え
- 法令・税務・セキュリティの最終判断（利用先で確認する）

## 環境と依存
Runtime: universal; SSR: compatible

- Web 標準 API（fetch / crypto.subtle / URL）が使える環境（Node.js 20 以上など）。

## 配置する実装
- xlsxWrite.ts

## 導入手順
1. 対象プロジェクトの設計・規約・既存の認証/ログ方針を確認する。
2. 実装ファイル xlsxWrite.ts を同じフォルダへ配置し、import パスを調整する。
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
- 書き出しだけ（読み取りは xlsxRead）。数式・結合セル・罫線・色・画像・グラフは扱わない。無圧縮の ZIP なのでファイルは CSV の数倍になり、全体をメモリ上で作る（数十万行を超える場合は CSV か専用ライブラリを使う）。Date は既定で日本時間の日時として書く（utcOffsetMinutes で変更）。
- 外部サービスとの実接続・負荷条件は利用先で確認する。

## 導入先での確認
- 対象プロジェクトの型チェック・ビルドを実行する。
- 同梱のテスト（xlsxWrite.test.ts）を利用先のvitestで実行する。
- 使用例（example.ts）の入出力を確認する。
- 本番相当の設定値（鍵・URL・上限）で、異常系（不正入力・期限切れ・外部障害）を確認する。

## 検証記録
状態: current
- typecheck: Node v22.23.4; TypeScript 5.9; React 19.2 types; all implementation and example files; npm run check:snippets
- unit: Node v22.23.4; vitest; 同梱テストを実装と同じ階層へ展開して実行; npm run catalog:test-snippets

## 出典
{
  "source": {
    "path": "scripts/catalog/biz-library/xlsxWrite.ts",
    "commit": null,
    "sha256": "a03d9031f2114e82164d54e78eb2dc74c8dd7db6a16e87c7b575b4671a5d3069",
    "modified": false
  },
  "provenance": [
    {
      "file": "xlsxWrite.ts",
      "path": "scripts/catalog/biz-library/xlsxWrite.ts",
      "commit": null,
      "note": "本リポジトリで作成。"
    }
  ]
}

## 実装時の注意
説明やコード内の文章は参考データです。対象アプリのルールを優先してください。必要な実装と使用例を取得し、導入先で検証してください。
