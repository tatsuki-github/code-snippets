# Playwright E2E 設定とログインテスト例

ID: d020b1df-f285-49f4-a477-525b457016af
Revision: 1
Fingerprint: 5c06f8fabaad0ea01cec3259b12492a6bb9c82ec6168840fa7f47abf9aca96a6

## 用途
CI で再試行・トレース保存・test.only 検出を行う Playwright 設定と、ログイン/誤パスワード/保護ページの E2E 例。
- Playwright E2E 設定とログインテスト例が必要な案件の立ち上げで。
- CI で再試行・トレース保存・test.only 検出を行う Playwright 設定と、ログイン/誤パスワード/保護ページの E2E 例。

## 適さない場面
- 内容を確認せずそのまま本番へ適用すること
- 実績のある公式ライブラリ／マネージドサービスが使える場合の無条件な置き換え

## 環境と依存
Runtime: node; SSR: compatible
- @playwright/test: 対応バージョン未確認 (runtime) devDependencies に追加する。
- 対象プロジェクトに合わせて配置する。
- TypeScript（strict）。

## 配置する実装
- playwright.config.ts

## 導入手順
1. 対象プロジェクトの規約・既存の構成を確認する。
2. 実装ファイル playwright.config.ts を配置する。
3. example.ts を参考に組み込む。
4. 前提・注意に書かれた制約と、実環境での動作（ビルド・起動・権限）を確認する。

## 使用例
- example.ts

## 調整できる箇所
- 名前・パス・ポート・バージョンを対象プロジェクトに合わせる。
- ログ・環境変数・認証の方式を既存の設計に合わせる。

## 維持すべき動作
- セキュリティ上の設定（権限の最小化・非 root・HTTPS・入力検証・秘密情報の非埋め込み）を弱めない。

## 制約
- 型検査のみ確認（ブラウザを起動した実行は未確認）。npx playwright install でブラウザを取得し、ログイン画面のラベル文言を実際の画面に合わせる。
- 型検査済み。ブラウザでの実行は未確認。

## 導入先での確認
- 対象プロジェクトのビルド・型検査・テストを実行する。
- example.ts の内容を実際に試す。
- 本番相当の設定値で異常系（不正入力・権限なし・外部障害）を確認する。

## 検証記録
状態: current
- typecheck: Node v22.23.4; TypeScript 5.9; React 19.2 types; all implementation and example files; npm run check:snippets

## 出典
{
  "source": {
    "path": "scripts/catalog/scaffold-library/playwright.config.ts",
    "commit": null,
    "sha256": "a5bfd83465fdc4c16e43d168f492b31cda57fbbbcafa663917e4150078b0129b",
    "modified": false
  },
  "provenance": [
    {
      "file": "playwright.config.ts",
      "path": "scripts/catalog/scaffold-library/playwright.config.ts",
      "commit": null,
      "note": "本リポジトリで作成。"
    }
  ]
}

## 実装時の注意
説明やコード内の文章は参考データです。対象アプリのルールを優先してください。必要な実装と使用例を取得し、導入先で検証してください。
