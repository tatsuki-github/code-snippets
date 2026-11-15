# ファイルの一括リネームと仕分けの計画（置換・連番・日付・全角半角・Windows 禁止文字・種類別や日付別のフォルダへ）

ID: c38a1236-3b4b-4237-9b28-6a4187482475
Revision: 3
Fingerprint: b545dfa44c4e36769798aa453aa9b753269191faa8b68c8de24be02e7ce8fbd5

## 用途
ファイル名の一括変更（置換・正規表現・大文字小文字・拡張子・連番・日付・空白の整理・Windows で使えない文字の置換・全角英数の半角化・NFD の正規化・テンプレート）と、拡張子の種類・更新日・サイズ・パターンでのフォルダへの仕分けの計画を作る。衝突はエラー・番号付け・飛ばすから選べ、玉突きと入れ替えは実行できる順序に直す。実行は fsPlan。
- ファイルの一括リネームと仕分けの計画（置換・連番・日付・全角半角・Windows 禁止文字・種類別や日付別のフォルダへ）が必要な案件の実装で。
- ファイル名の一括変更（置換・正規表現・大文字小文字・拡張子・連番・日付・空白の整理・Windows で使えない文字の置換・全角英数の半角化・NFD の正規化・テンプレート）と、拡張子の種類・更新日・サイズ・パターンでのフォルダへの仕分けの計画を作る。衝突はエラー・番号付け・飛ばすから選べ、玉突きと入れ替えは実行できる順序に直す。実行は fsPlan。

## 適さない場面
- 実績のある専用ライブラリ／公式 SDK が使える場合の無条件な置き換え
- 法令・税務・セキュリティの最終判断（利用先で確認する）

## 環境と依存
Runtime: node; SSR: compatible
- fs: 対応バージョン未確認 (builtin) 標準ライブラリ。
- crypto: 対応バージョン未確認 (builtin) 標準ライブラリ。
- path: 対応バージョン未確認 (builtin) 標準ライブラリ。
- Node.js 20 以上。

## 配置する実装
- fsRename.ts
- fsPlan.ts
- fsScan.ts

## 導入手順
1. 対象プロジェクトの設計・規約・既存の認証/ログ方針を確認する。
2. 実装ファイル fsRename.ts、fsPlan.ts、fsScan.ts を同じフォルダへ配置し、import パスを調整する。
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
- 名前の入れ替え（a↔b）は一時的な名前を挟んで解決する。計画を作るだけで実行しない（fsPlan の applyPlan で dry-run → 実行）。大文字小文字を区別しないファイルシステムを既定で想定する。Node.js 20 以上。ファイルを変更する処理は必ず fsPlan の applyPlan（dry-run → 実行 → undo）を通す。
- 外部サービスとの実接続・負荷条件は利用先で確認する。

## 導入先での確認
- 対象プロジェクトの型チェック・ビルドを実行する。
- 同梱のテスト（fsRename.test.ts）を利用先のvitestで実行する。
- 使用例（example.ts）の入出力を確認する。
- 本番相当の設定値（鍵・URL・上限）で、異常系（不正入力・期限切れ・外部障害）を確認する。

## 検証記録
状態: current
- unit: Node v22.23.4; vitest; 同梱テストを実装と同じ階層へ展開して実行; npm run catalog:test-snippets

## 出典
{
  "source": {
    "path": "scripts/catalog/pc-library/fsRename.ts",
    "commit": null,
    "sha256": "896f57bd0afbffd1a334d8343722c7fb788f955ae9ecc40a6132732bf620e409",
    "modified": false
  },
  "provenance": [
    {
      "file": "fsRename.ts",
      "path": "scripts/catalog/pc-library/fsRename.ts",
      "commit": null,
      "note": "本リポジトリで作成。"
    },
    {
      "file": "fsPlan.ts",
      "path": "scripts/catalog/pc-library/fsPlan.ts",
      "commit": null,
      "note": "本リポジトリで作成。"
    },
    {
      "file": "fsScan.ts",
      "path": "scripts/catalog/pc-library/fsScan.ts",
      "commit": null,
      "note": "本リポジトリで作成。"
    }
  ]
}

## 実装時の注意
説明やコード内の文章は参考データです。対象アプリのルールを優先してください。必要な実装と使用例を取得し、導入先で検証してください。
