# Dev Container の設定（Node.js と PostgreSQL の開発環境をそろえる）

ID: 0e05045e-7f73-4f63-8abf-6e66cd8bfbaa
Revision: 1
Fingerprint: 9e9717631776a1799c2652a94ee7becec5694bc826fe9f2d2fddc5005046f267

## 用途
docker-compose の開発用構成で、同じ版の Node.js・GitHub CLI・拡張機能・ポートの転送・初回の npm ci とマイグレーションを、VS Code と Codespaces でそろえる。
- Dev Container の設定（Node.js と PostgreSQL の開発環境をそろえる）が必要な案件の立ち上げで。
- docker-compose の開発用構成で、同じ版の Node.js・GitHub CLI・拡張機能・ポートの転送・初回の npm ci とマイグレーションを、VS Code と Codespaces でそろえる。

## 適さない場面
- 内容を確認せずそのまま本番へ適用すること
- 実績のある公式ライブラリ／マネージドサービスが使える場合の無条件な置き換え

## 環境と依存
Runtime: universal; SSR: compatible

- 配置先: .devcontainer/devcontainer.json
- 対象ツールのバージョンを確認する。

## 配置する実装
- devcontainer.json

## 導入手順
1. 対象プロジェクトの規約・既存の構成を確認する。
2. 実装ファイル devcontainer.json を配置する（.devcontainer/devcontainer.json）。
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
- 秘密は書かない（Codespaces secrets か .env）。service 名は compose に合わせる。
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
    "path": "scripts/catalog/scaffold-library/devcontainer.json",
    "commit": null,
    "sha256": "0a6eec349a45750e804440689fd158b191c94e01c5f05fa50200c54ead88bf2a",
    "modified": false
  },
  "provenance": [
    {
      "file": "devcontainer.json",
      "path": "scripts/catalog/scaffold-library/devcontainer.json",
      "commit": null,
      "note": "本リポジトリで作成。"
    }
  ]
}

## 実装時の注意
説明やコード内の文章は参考データです。対象アプリのルールを優先してください。必要な実装と使用例を取得し、導入先で検証してください。
