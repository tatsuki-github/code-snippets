# API ミドルウェア集（リクエストID・CORS・レート制限・セキュリティヘッダー・Bearer 認証）

ID: 1d8e95cf-a9f1-4ecd-b2cf-06148db74785
Revision: 2
Fingerprint: 7c4ac5016c67fac6a4756f5b7505bc66442f7333d123a50615751846640cf8d1

## 用途
requestId / securityHeaders / cors / bodyLimit / rateLimit / bearerAuth / accessLog。
- API ミドルウェア集（リクエストID・CORS・レート制限・セキュリティヘッダー・Bearer 認証）が必要な案件の立ち上げで。
- requestId / securityHeaders / cors / bodyLimit / rateLimit / bearerAuth / accessLog。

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
状態: current
- typecheck: Node v24.12.0; TypeScript 5.9; React 19.2 types; all implementation and example files; npm run check:snippets

## 出典
{
  "source": {
    "path": "scripts/catalog/scaffold-library/middleware.ts",
    "commit": null,
    "sha256": "83a77f76ef11d538e1ffd4223c1a3c5f34e1d0ccb73cea3d3876c8ef4979bd2a",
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
