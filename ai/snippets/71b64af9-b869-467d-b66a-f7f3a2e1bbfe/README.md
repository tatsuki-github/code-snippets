# HTTP API の最小フレームワーク（ルーティング・ミドルウェア・エラー処理）

ID: 71b64af9-b869-467d-b66a-f7f3a2e1bbfe
Revision: 6
Fingerprint: 018b84dd2ae6722e85306310c24a75a704f342f2267186acd1a23fad61dd808b

## 用途
Request/Response だけで動くルーター + ミドルウェア + 統一エラー形式。Workers / Node / Deno / Bun で共通。
- HTTP API の最小フレームワーク（ルーティング・ミドルウェア・エラー処理）が必要な案件の立ち上げで。
- Request/Response だけで動くルーター + ミドルウェア + 統一エラー形式。Workers / Node / Deno / Bun で共通。

## 適さない場面
- 内容を確認せずそのまま本番へ適用すること
- 実績のある公式ライブラリ／マネージドサービスが使える場合の無条件な置き換え

## 環境と依存
Runtime: universal; SSR: compatible

- 対象プロジェクトに合わせて配置する。
- TypeScript（strict）。

## 配置する実装
- httpApp.ts

## 導入手順
1. 対象プロジェクトの規約・既存の構成を確認する。
2. 実装ファイル httpApp.ts を配置する。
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
- 機能は最小限（ワイルドカード・ネストルーターは無し）。大規模化する場合は Hono / Fastify などへ移行する前提のインターフェースにしてある。
- 単体テスト（tests/scaffold-*.test.ts）で境界値・異常系・攻撃的入力を検証済み。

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
    "path": "scripts/catalog/scaffold-library/httpApp.ts",
    "commit": null,
    "sha256": "1d458794b3887c078b7db7822407b13d05b7631dcec9bb685431a2f1fca5f415",
    "modified": false
  },
  "provenance": [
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
