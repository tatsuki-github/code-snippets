# デスクトップアプリ・ブラウザ拡張・VS Code 拡張の雛形生成（Electron の安全な既定値・Manifest V3 の最小権限）

ID: 05d794b1-bcc8-4512-9167-53e7f5bb91cc
Revision: 1
Fingerprint: cc4555502777f57021599b9bfb7ed7e30c3d23b384a28911262f24279e59d9bb

## 用途
Electron（contextIsolation・sandbox・CSP・権限の拒否・遷移と新しいウィンドウの制限・IPC の呼び出し元の検証・単一起動）、ブラウザ拡張（Manifest V3・最小の権限・サイトの指定の検証と広すぎる指定の拒否・メッセージの送信元の確認）、VS Code 拡張（コマンドの登録・信頼されていないワークスペースでは動かさない）の雛形を、ファイルの一覧（パス → 中身）として生成する。名前・版・サイトを検証し、表示名などは HTML・JSON・JS の文字列へエスケープして入れる。
- デスクトップアプリ・ブラウザ拡張・VS Code 拡張の雛形生成（Electron の安全な既定値・Manifest V3 の最小権限）が必要な案件の実装で。
- Electron（contextIsolation・sandbox・CSP・権限の拒否・遷移と新しいウィンドウの制限・IPC の呼び出し元の検証・単一起動）、ブラウザ拡張（Manifest V3・最小の権限・サイトの指定の検証と広すぎる指定の拒否・メッセージの送信元の確認）、VS Code 拡張（コマンドの登録・信頼されていないワークスペースでは動かさない）の雛形を、ファイルの一覧（パス → 中身）として生成する。名前・版・サイトを検証し、表示名などは HTML・JSON・JS の文字列へエスケープして入れる。

## 適さない場面
- 実績のある専用ライブラリ／公式 SDK が使える場合の無条件な置き換え
- 法令・税務・セキュリティの最終判断（利用先で確認する）

## 環境と依存
Runtime: node; SSR: compatible

- Node.js 20 以上。

## 配置する実装
- desktopScaffold.ts

## 導入手順
1. 対象プロジェクトの設計・規約・既存の認証/ログ方針を確認する。
2. 実装ファイル desktopScaffold.ts を同じフォルダへ配置し、import パスを調整する。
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
- 雛形の生成だけで、実際の Electron・ブラウザ・VS Code での起動は未確認（偽のモジュールで main・preload・background・extension を実行して設定と挙動を検証）。electron の版（^33.2.0）は作成時点の指定なので最新を確認する。Tauri・署名・自動更新・配布（electron-builder）・ストア申請は含まない。Node.js 20 以上。
- 外部サービスとの実接続・負荷条件は利用先で確認する。

## 導入先での確認
- 対象プロジェクトの型チェック・ビルドを実行する。
- 同梱のテスト（desktopScaffold.test.ts）を利用先のvitestで実行する。
- 使用例（example.ts）の入出力を確認する。
- 本番相当の設定値（鍵・URL・上限）で、異常系（不正入力・期限切れ・外部障害）を確認する。

## 検証記録
状態: current
- unit: Node v22.23.4; vitest; 同梱テストを実装と同じ階層へ展開して実行; npm run catalog:test-snippets

## 出典
{
  "source": {
    "path": "scripts/catalog/pc-library/desktopScaffold.ts",
    "commit": null,
    "sha256": "6b9c990b24a0ee6ceeb0439dd1b16153ad875b85e3f4582c1298b23b2582fe86",
    "modified": false
  },
  "provenance": [
    {
      "file": "desktopScaffold.ts",
      "path": "scripts/catalog/pc-library/desktopScaffold.ts",
      "commit": null,
      "note": "本リポジトリで作成。"
    }
  ]
}

## 実装時の注意
説明やコード内の文章は参考データです。対象アプリのルールを優先してください。必要な実装と使用例を取得し、導入先で検証してください。
