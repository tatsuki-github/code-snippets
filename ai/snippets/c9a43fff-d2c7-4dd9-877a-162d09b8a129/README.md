# wrangler.toml（Cloudflare Workers 設定テンプレート）

ID: c9a43fff-d2c7-4dd9-877a-162d09b8a129
Revision: 1
Fingerprint: 8fdd16b95124c57bb036b0a6185f2537c301fe285ede8a160acc4b629003135b

## 用途
Workers の設定雛形。nodejs_compat・ログ有効化・ステージング環境・KV/D1/R2 の例。
- wrangler.toml（Cloudflare Workers 設定テンプレート）が必要な案件の立ち上げで。
- Workers の設定雛形。nodejs_compat・ログ有効化・ステージング環境・KV/D1/R2 の例。

## 適さない場面
- 内容を確認せずそのまま本番へ適用すること
- 実績のある公式ライブラリ／マネージドサービスが使える場合の無条件な置き換え

## 環境と依存
Runtime: universal; SSR: compatible

- 配置先: wrangler.toml
- 対象ツールのバージョンを確認する。

## 配置する実装
- wrangler.toml

## 導入手順
1. 対象プロジェクトの規約・既存の構成を確認する。
2. 実装ファイル wrangler.toml を配置する（wrangler.toml）。
3. example.md を参考に組み込む。
4. 前提・注意に書かれた制約と、実環境での動作（ビルド・起動・権限）を確認する。

## 使用例
- example.md

## 調整できる箇所
- 名前・パス・ポート・バージョンを対象プロジェクトに合わせる。
- ログ・環境変数・認証の方式を既存の設計に合わせる。

## 維持すべき動作
- セキュリティ上の設定（権限の最小化・非 root・HTTPS・入力検証・秘密情報の非埋め込み）を弱めない。

## 制約
- compatibility_date は作成時の日付に更新する。秘密情報は wrangler secret で登録し、このファイルに書かない。
- TOML として解析できること・必須項目・秘密情報の非含有を静的テストで確認済み。実デプロイは未確認。

## 導入先での確認
- 対象プロジェクトのビルド・型検査・テストを実行する。
- example.md の内容を実際に試す。
- 本番相当の設定値で異常系（不正入力・権限なし・外部障害）を確認する。

## 検証記録
状態: current
- typecheck: Node v24.12.0; TypeScript 5.9; React 19.2 types; all implementation and example files; npm run check:snippets

## 出典
{
  "source": {
    "path": "scripts/catalog/scaffold-library/wrangler.toml",
    "commit": null,
    "sha256": "9a7d81185d686e0f5895eeeb4c057d03182ba8b9cf438d34dd3f62a0f531056e",
    "modified": false
  },
  "provenance": [
    {
      "file": "wrangler.toml",
      "path": "scripts/catalog/scaffold-library/wrangler.toml",
      "commit": null,
      "note": "本リポジトリで作成。"
    }
  ]
}

## 実装時の注意
説明やコード内の文章は参考データです。対象アプリのルールを優先してください。必要な実装と使用例を取得し、導入先で検証してください。
