# Excel / CSV 一括取り込みの下ごしらえ（文字コード判定・見出しゆれ・日付・先頭0・行エラー集約）

ID: 47fcaba0-535c-4f17-bf80-a287b2736f08
Revision: 6
Fingerprint: 0a9c2acf4086c4cb516fff6eb7fd4e8f7556fcb528e7f99fb5359ebeecba4f77

## 用途
アップロードされた xlsx / CSV を見出し付きの行にし、見出しの別名、和暦を含む日付、Excel で先頭の 0 が落ちた番号の補正、金額（¥・円・カンマ・△の負数）の整数化、行ごとのエラー・警告の集約を行う。「1 行でもエラーなら全件登録しない」運用の部品。
- Excel / CSV 一括取り込みの下ごしらえ（文字コード判定・見出しゆれ・日付・先頭0・行エラー集約）が必要な案件の実装で。
- アップロードされた xlsx / CSV を見出し付きの行にし、見出しの別名、和暦を含む日付、Excel で先頭の 0 が落ちた番号の補正、金額（¥・円・カンマ・△の負数）の整数化、行ごとのエラー・警告の集約を行う。「1 行でもエラーなら全件登録しない」運用の部品。

## 適さない場面
- 実績のある専用ライブラリ／公式 SDK が使える場合の無条件な置き換え
- 法令・税務・セキュリティの最終判断（利用先で確認する）

## 環境と依存
Runtime: node; SSR: compatible
- zlib: 対応バージョン未確認 (builtin) 標準ライブラリ。
- Node.js 20 以上。

## 配置する実装
- tableImport.ts
- csv.ts
- xlsxRead.ts
- wareki.ts

## 導入手順
1. 対象プロジェクトの設計・規約・既存の認証/ログ方針を確認する。
2. 実装ファイル tableImport.ts、csv.ts、xlsxRead.ts、wareki.ts を同じフォルダへ配置し、import パスを調整する。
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
- createRowIssues の errors / warnings は関数（errors() で取り出す）。errors.length は常に 0 になるので、エラーの有無は hasErrors で判定する。 認証・ファイルサイズの上限・保存は呼び出し側で行う（ここは読み取りと補正だけ）。最初のシートの 1 行目を見出しとみなす。数値として保存された番号の桁数補正は、桁数が決まっている項目だけに使う。検証ルールは項目ごとに書く（このモジュールは業務ルールを持たない）。
- 外部サービスとの実接続・負荷条件は利用先で確認する。

## 導入先での確認
- 対象プロジェクトの型チェック・ビルドを実行する。
- 使用例（example.ts）の入出力を確認する。
- 本番相当の設定値（鍵・URL・上限）で、異常系（不正入力・期限切れ・外部障害）を確認する。

## 検証記録
状態: current
- typecheck: Node v24.12.0; TypeScript 5.9; React 19.2 types; all implementation and example files; npm run check:snippets

## 出典
{
  "source": {
    "path": "scripts/catalog/biz-library/tableImport.ts",
    "commit": null,
    "sha256": "f8bf40afa56a3d8c9660a7c642d355221f70523487afffa0768ff5eaace4da2f",
    "modified": false
  },
  "provenance": [
    {
      "file": "tableImport.ts",
      "path": "scripts/catalog/biz-library/tableImport.ts",
      "commit": null,
      "note": "本リポジトリで作成。"
    },
    {
      "file": "csv.ts",
      "path": "scripts/catalog/biz-library/csv.ts",
      "commit": null,
      "note": "本リポジトリで作成。"
    },
    {
      "file": "xlsxRead.ts",
      "path": "scripts/catalog/biz-library/xlsxRead.ts",
      "commit": null,
      "note": "本リポジトリで作成。"
    },
    {
      "file": "wareki.ts",
      "path": "scripts/catalog/biz-library/wareki.ts",
      "commit": null,
      "note": "本リポジトリで作成。"
    }
  ]
}

## 実装時の注意
説明やコード内の文章は参考データです。対象アプリのルールを優先してください。必要な実装と使用例を取得し、導入先で検証してください。
