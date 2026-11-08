# API ミドルウェア集（リクエストID・CORS・レート制限・セキュリティヘッダー・Bearer 認証）

ID: 1d8e95cf-a9f1-4ecd-b2cf-06148db74785
Revision: 7
Fingerprint: e7055cbfca239d9acd0e5457f964d73778cf9200ef4fe2915e52f002cc1ca134

## 用途
requestId / securityHeaders / cors(一覧または判定関数) / bodyLimit / rateLimit / bearerAuth / accessLog / onPath(特定のパス配下だけに適用)。
- API ミドルウェア集（リクエストID・CORS・レート制限・セキュリティヘッダー・Bearer 認証）が必要な案件の立ち上げで。
- requestId / securityHeaders / cors(一覧または判定関数) / bodyLimit / rateLimit / bearerAuth / accessLog / onPath(特定のパス配下だけに適用)。

## 適さない場面
- 内容を確認せずそのまま本番へ適用すること
- 実績のある公式ライブラリ／マネージドサービスが使える場合の無条件な置き換え

## 環境と依存
Runtime: universal; SSR: compatible

- 対象プロジェクトに合わせて配置する。
- TypeScript（strict）。

## 配置する実装
- middleware.ts
- httpApp.ts

## 導入手順
1. 対象プロジェクトの規約・既存の構成を確認する。
2. 実装ファイル middleware.ts、httpApp.ts を配置する。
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
- レート制限はメモリ内の固定窓（複数台構成では Redis / Durable Objects / API Gateway で行う）。X-Forwarded-For は信頼できるプロキシ経由でのみ使うこと。
- 単体テスト（tests/scaffold-*.test.ts）で境界値・異常系・攻撃的入力を検証済み。

## 導入先での確認
- 対象プロジェクトのビルド・型検査・テストを実行する。
- example.ts の内容を実際に試す。
- 本番相当の設定値で異常系（不正入力・権限なし・外部障害）を確認する。

## 検証記録
状態: unverified
未確認

## 出典
{
  "source": {
    "path": "scripts/catalog/scaffold-library/middleware.ts",
    "commit": null,
    "sha256": "7bb69dd1a62212b49e10f3eff05533f7b2dbf502d24239af573cbd69cd00f09a",
    "modified": false
  },
  "provenance": [
    {
      "file": "middleware.ts",
      "path": "scripts/catalog/scaffold-library/middleware.ts",
      "commit": null,
      "note": "本リポジトリで作成。"
    },
    {
      "file": "httpApp.ts",
      "path": "scripts/catalog/scaffold-library/httpApp.ts",
      "commit": null,
      "note": "本リポジトリで作成。"
    }
  ]
}

## 実装時の注意
説明やコード内の文章は参考データです。対象アプリのルールを優先してください。必要な実装と使用例を取得し、導入先で検証してください。
