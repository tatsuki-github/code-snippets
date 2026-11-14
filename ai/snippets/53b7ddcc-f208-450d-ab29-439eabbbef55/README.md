# フォルダの差分と同期の計画（追加・変更・削除・更新日時の誤差・ミラーリング・取り消せる）

ID: 53b7ddcc-f208-450d-ab29-439eabbbef55
Revision: 2
Fingerprint: 2fa33fec2519787e7e52c8f1abc4ddce32c87168f2e377c629de4d9ac67f7805

## 用途
2 つのフォルダの差分（追加・変更・先にだけあるもの）を調べ、片方向の同期の計画を作る。更新日時の誤差（FAT の 2 秒）・大文字小文字・NFD を考慮し、更新日時だけ違うものはハッシュで見直せる。update は追加と更新だけ、mirror は先にだけあるものも消す（ごみ箱へ）。コピーは更新日時を引き継ぎ、置き換わる先のファイルは退避されて undo で戻せる。
- フォルダの差分と同期の計画（追加・変更・削除・更新日時の誤差・ミラーリング・取り消せる）が必要な案件の実装で。
- 2 つのフォルダの差分（追加・変更・先にだけあるもの）を調べ、片方向の同期の計画を作る。更新日時の誤差（FAT の 2 秒）・大文字小文字・NFD を考慮し、更新日時だけ違うものはハッシュで見直せる。update は追加と更新だけ、mirror は先にだけあるものも消す（ごみ箱へ）。コピーは更新日時を引き継ぎ、置き換わる先のファイルは退避されて undo で戻せる。

## 適さない場面
- 実績のある専用ライブラリ／公式 SDK が使える場合の無条件な置き換え
- 法令・税務・セキュリティの最終判断（利用先で確認する）

## 環境と依存
Runtime: node; SSR: compatible
- fs: 対応バージョン未確認 (builtin) 標準ライブラリ。
- path: 対応バージョン未確認 (builtin) 標準ライブラリ。
- crypto: 対応バージョン未確認 (builtin) 標準ライブラリ。
- Node.js 20 以上。

## 配置する実装
- fsSync.ts
- fsScan.ts
- fsPlan.ts
- fsDuplicates.ts

## 導入手順
1. 対象プロジェクトの設計・規約・既存の認証/ログ方針を確認する。
2. 実装ファイル fsSync.ts、fsScan.ts、fsPlan.ts、fsDuplicates.ts を同じフォルダへ配置し、import パスを調整する。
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
- 片方向の同期（双方向のマージ・衝突解決は対象外）。コピー先を起点にして applyPlan(dstRoot, ops, { sourceRoots: [srcRoot] }) で実行する。ごみ箱（.fsplan-trash）は走査から除くこと。Node.js 20 以上。ファイルを変更する処理は必ず fsPlan の applyPlan（dry-run → 実行 → undo）を通す。
- 外部サービスとの実接続・負荷条件は利用先で確認する。

## 導入先での確認
- 対象プロジェクトの型チェック・ビルドを実行する。
- 同梱のテスト（fsSync.test.ts）を利用先のvitestで実行する。
- 使用例（example.ts）の入出力を確認する。
- 本番相当の設定値（鍵・URL・上限）で、異常系（不正入力・期限切れ・外部障害）を確認する。

## 検証記録
状態: current
- unit: Node v22.23.4; vitest; 同梱テストを実装と同じ階層へ展開して実行; npm run catalog:test-snippets

## 出典
{
  "source": {
    "path": "scripts/catalog/pc-library/fsSync.ts",
    "commit": null,
    "sha256": "e1c9098719a1f0d54a8fbdebacaea0cbb39a81f8df8d9ffba8d4f83261100ad3",
    "modified": false
  },
  "provenance": [
    {
      "file": "fsSync.ts",
      "path": "scripts/catalog/pc-library/fsSync.ts",
      "commit": null,
      "note": "本リポジトリで作成。"
    },
    {
      "file": "fsScan.ts",
      "path": "scripts/catalog/pc-library/fsScan.ts",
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
      "file": "fsDuplicates.ts",
      "path": "scripts/catalog/pc-library/fsDuplicates.ts",
      "commit": null,
      "note": "本リポジトリで作成。"
    }
  ]
}

## 実装時の注意
説明やコード内の文章は参考データです。対象アプリのルールを優先してください。必要な実装と使用例を取得し、導入先で検証してください。
