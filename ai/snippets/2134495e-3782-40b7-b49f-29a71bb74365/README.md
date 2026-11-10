# Node.js で fetch ハンドラーを動かすサーバー（グレースフルシャットダウン）

ID: 2134495e-3782-40b7-b49f-29a71bb74365
Revision: 10
Fingerprint: f22239c198137f612829758fbfc03643863913446eb8276865f7493059175fcf

## 用途
app.fetch を node:http で配信する。ボディ上限・Set-Cookie 複数・ストリーミング・SIGTERM での停止待ち。
- Node.js で fetch ハンドラーを動かすサーバー（グレースフルシャットダウン）が必要な案件の立ち上げで。
- app.fetch を node:http で配信する。ボディ上限・Set-Cookie 複数・ストリーミング・SIGTERM での停止待ち。

## 適さない場面
- 内容を確認せずそのまま本番へ適用すること
- 実績のある公式ライブラリ／マネージドサービスが使える場合の無条件な置き換え

## 環境と依存
Runtime: node; SSR: compatible
- http: 対応バージョン未確認 (builtin) 標準ライブラリ。
- stream: 対応バージョン未確認 (builtin) 応答のバックプレッシャーと切断を処理する。
- 対象プロジェクトに合わせて配置する。
- TypeScript（strict）。

## 配置する実装
- nodeServer.ts
- httpApp.ts

## 導入手順
1. 対象プロジェクトの規約・既存の構成を確認する。
2. 実装ファイル nodeServer.ts、httpApp.ts を配置する。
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
- HTTP/2・WebSocket は未対応。リバースプロキシ配下では trustProxy を指定し、X-Forwarded-* を信頼できる経路に限定する。
- 単体テスト（tests/scaffold-*.test.ts）で境界値・異常系・攻撃的入力を検証済み。実際に listen して応答を確認。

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
    "path": "scripts/catalog/scaffold-library/nodeServer.ts",
    "commit": null,
    "sha256": "1811a7167856fa4ba50cbf643d03b872765cc350b2d7cd92ee5ed7a5ad3a1d50",
    "modified": false
  },
  "provenance": [
    {
      "file": "nodeServer.ts",
      "path": "scripts/catalog/scaffold-library/nodeServer.ts",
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
