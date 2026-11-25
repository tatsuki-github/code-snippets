# nginx のリバースプロキシ（HTTPS・セキュリティヘッダー・SPA と API・WebSocket・ログインのレート制限）

ID: ea4e2c01-69de-45ab-ad33-38ba9d180f3a
Revision: 1
Fingerprint: 969f89a8bd8bd18f5de557ee2b373a6ca649330aa43320b22754bc0248ab3282

## 用途
HTTP→HTTPS・TLS 1.2 / 1.3・HSTS と各種セキュリティヘッダー・版を隠す・隠しファイルを返さない・ハッシュ付き assets の長期キャッシュ・SPA のフォールバック・/api の転送（WebSocket・接続元 IP）・ログインの IP ごとのレート制限。
- nginx のリバースプロキシ（HTTPS・セキュリティヘッダー・SPA と API・WebSocket・ログインのレート制限）が必要な案件の立ち上げで。
- HTTP→HTTPS・TLS 1.2 / 1.3・HSTS と各種セキュリティヘッダー・版を隠す・隠しファイルを返さない・ハッシュ付き assets の長期キャッシュ・SPA のフォールバック・/api の転送（WebSocket・接続元 IP）・ログインの IP ごとのレート制限。

## 適さない場面
- 内容を確認せずそのまま本番へ適用すること
- 実績のある公式ライブラリ／マネージドサービスが使える場合の無条件な置き換え

## 環境と依存
Runtime: universal; SSR: compatible

- 配置先: /etc/nginx/conf.d/app.conf
- 対象ツールのバージョンを確認する。

## 配置する実装
- nginx.conf

## 導入手順
1. 対象プロジェクトの規約・既存の構成を確認する。
2. 実装ファイル nginx.conf を配置する（/etc/nginx/conf.d/app.conf）。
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
- add_header は location に書くと外側から引き継がれないので、location ごとに書いている。CSP はアプリに合わせて調整する。http2 on は nginx 1.25.1 以上。
- 構造と安全設定を静的テスト（tests/scaffold-ops.test.ts）で確認済み。実環境への適用は未確認。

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
    "path": "scripts/catalog/scaffold-library/nginx.conf",
    "commit": null,
    "sha256": "46e9f4f5eaed2a0e9258386fcf4385a1a4f376d15b40b638f42171ceef0c1898",
    "modified": false
  },
  "provenance": [
    {
      "file": "nginx.conf",
      "path": "scripts/catalog/scaffold-library/nginx.conf",
      "commit": null,
      "note": "本リポジトリで作成。"
    }
  ]
}

## 実装時の注意
説明やコード内の文章は参考データです。対象アプリのルールを優先してください。必要な実装と使用例を取得し、導入先で検証してください。
