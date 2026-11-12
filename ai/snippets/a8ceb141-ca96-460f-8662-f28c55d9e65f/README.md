# GitHub Actions: GHCR へ Docker イメージを公開

ID: a8ceb141-ca96-460f-8662-f28c55d9e65f
Revision: 1
Fingerprint: c6bcc36d526b4ec49f4dbd0ac917eadde2da944a31f154355b6ed5b77a8539e6

## 用途
タグ(v*)の push でビルドして GHCR へ公開。最小権限・メタデータタグ・ビルドキャッシュ。
- GitHub Actions: GHCR へ Docker イメージを公開が必要な案件の立ち上げで。
- タグ(v*)の push でビルドして GHCR へ公開。最小権限・メタデータタグ・ビルドキャッシュ。

## 適さない場面
- 内容を確認せずそのまま本番へ適用すること
- 実績のある公式ライブラリ／マネージドサービスが使える場合の無条件な置き換え

## 環境と依存
Runtime: universal; SSR: compatible

- 配置先: .github/workflows/docker-publish.yml
- 対象ツールのバージョンを確認する。

## 配置する実装
- docker-publish.yml

## 導入手順
1. 対象プロジェクトの規約・既存の構成を確認する。
2. 実装ファイル docker-publish.yml を配置する（.github/workflows/docker-publish.yml）。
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
- file: を実際の Dockerfile 名に合わせる。実際の公開は未確認（構造と権限を静的に検証）。
- YAML 構造・権限・認証方式を静的テストで確認済み。実公開は未確認。

## 導入先での確認
- 対象プロジェクトのビルド・型検査・テストを実行する。
- example.md の内容を実際に試す。
- 本番相当の設定値で異常系（不正入力・権限なし・外部障害）を確認する。

## 検証記録
状態: current
- typecheck: Node v22.23.4; TypeScript 5.9; React 19.2 types; all implementation and example files; npm run check:snippets

## 出典
{
  "source": {
    "path": "scripts/catalog/scaffold-library/docker-publish.yml",
    "commit": null,
    "sha256": "7f64a0ef471d58e75431d64ab5c1aaacdcdf8a7d4a15af3074a1f0dfc1b9306f",
    "modified": false
  },
  "provenance": [
    {
      "file": "docker-publish.yml",
      "path": "scripts/catalog/scaffold-library/docker-publish.yml",
      "commit": null,
      "note": "本リポジトリで作成。"
    }
  ]
}

## 実装時の注意
説明やコード内の文章は参考データです。対象アプリのルールを優先してください。必要な実装と使用例を取得し、導入先で検証してください。
