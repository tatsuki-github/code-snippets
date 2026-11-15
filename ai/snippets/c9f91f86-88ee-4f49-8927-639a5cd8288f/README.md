# ZIP の作成・読み取り・安全な展開（日本語名・Shift_JIS の古い ZIP・Zip Slip と圧縮爆弾とシンボリックリンクの防止）

ID: c9f91f86-88ee-4f49-8927-639a5cd8288f
Revision: 3
Fingerprint: 2ed18ad377f148ad7fd7fbd71165bb899e4c1ea38bf983342012db7d7c41fc39

## 用途
外部ライブラリなしで ZIP を作成（deflate / 無圧縮・UTF-8 名・UTC の更新日時・権限・フォルダ）、読み取り（CRC とサイズを確認・UTF-8 フラグのない古い ZIP は Shift_JIS）、安全に展開する。展開は外へ出るパス（../ ・絶対・ドライブ文字）・展開先のシンボリックリンク経由の書き込み・ZIP 内のシンボリックリンク・圧縮爆弾（合計・1 ファイル・倍率の上限）・上書き・特殊な権限ビットを防ぐ。
- ZIP の作成・読み取り・安全な展開（日本語名・Shift_JIS の古い ZIP・Zip Slip と圧縮爆弾とシンボリックリンクの防止）が必要な案件の実装で。
- 外部ライブラリなしで ZIP を作成（deflate / 無圧縮・UTF-8 名・UTC の更新日時・権限・フォルダ）、読み取り（CRC とサイズを確認・UTF-8 フラグのない古い ZIP は Shift_JIS）、安全に展開する。展開は外へ出るパス（../ ・絶対・ドライブ文字）・展開先のシンボリックリンク経由の書き込み・ZIP 内のシンボリックリンク・圧縮爆弾（合計・1 ファイル・倍率の上限）・上書き・特殊な権限ビットを防ぐ。

## 適さない場面
- 実績のある専用ライブラリ／公式 SDK が使える場合の無条件な置き換え
- 法令・税務・セキュリティの最終判断（利用先で確認する）

## 環境と依存
Runtime: node; SSR: compatible
- fs: 対応バージョン未確認 (builtin) 標準ライブラリ。
- path: 対応バージョン未確認 (builtin) 標準ライブラリ。
- zlib: 対応バージョン未確認 (builtin) 標準ライブラリ。
- Node.js 20 以上。

## 配置する実装
- zipArchive.ts

## 導入手順
1. 対象プロジェクトの設計・規約・既存の認証/ログ方針を確認する。
2. 実装ファイル zipArchive.ts を同じフォルダへ配置し、import パスを調整する。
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
- ZIP64（4GB 以上・65535 件以上）・暗号化（検出して拒否）・分割 ZIP・deflate 以外の圧縮方式は非対応。メモリ上で処理するので数百 MB までの用途向け。ユーザーから受け取った ZIP は必ず extractZip で展開する。Node.js 20 以上。ファイルを変更する処理は必ず fsPlan の applyPlan（dry-run → 実行 → undo）を通す。
- 外部サービスとの実接続・負荷条件は利用先で確認する。

## 導入先での確認
- 対象プロジェクトの型チェック・ビルドを実行する。
- 同梱のテスト（zipArchive.test.ts）を利用先のvitestで実行する。
- 使用例（example.ts）の入出力を確認する。
- 本番相当の設定値（鍵・URL・上限）で、異常系（不正入力・期限切れ・外部障害）を確認する。

## 検証記録
状態: current
- unit: Node v22.23.4; vitest; 同梱テストを実装と同じ階層へ展開して実行; npm run catalog:test-snippets

## 出典
{
  "source": {
    "path": "scripts/catalog/pc-library/zipArchive.ts",
    "commit": null,
    "sha256": "ae3ad4a2d5fac1e6eeb06380cec8a4753b1dcfedef2a095afefff7ebaae9d9b9",
    "modified": false
  },
  "provenance": [
    {
      "file": "zipArchive.ts",
      "path": "scripts/catalog/pc-library/zipArchive.ts",
      "commit": null,
      "note": "本リポジトリで作成。"
    }
  ]
}

## 実装時の注意
説明やコード内の文章は参考データです。対象アプリのルールを優先してください。必要な実装と使用例を取得し、導入先で検証してください。
