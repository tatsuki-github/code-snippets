# docker-compose（開発用: アプリ + PostgreSQL + Redis）

ID: 8a2e7d92-4837-4d96-a4bb-82d381632028
Revision: 1
Fingerprint: 3514bf541313181e3a6370954038f4f6e880fc07470cdb07f758ec31d86f74e9

## 用途
ヘルスチェックで起動順を保証する開発用構成。DB/Redis はローカルのみ公開、パスワードは環境変数必須。
- docker-compose（開発用: アプリ + PostgreSQL + Redis）が必要な案件の立ち上げで。
- ヘルスチェックで起動順を保証する開発用構成。DB/Redis はローカルのみ公開、パスワードは環境変数必須。

## 適さない場面
- 内容を確認せずそのまま本番へ適用すること
- 実績のある公式ライブラリ／マネージドサービスが使える場合の無条件な置き換え

## 環境と依存
Runtime: universal; SSR: compatible

- 配置先: docker-compose.dev.yml
- 対象ツールのバージョンを確認する。

## 配置する実装
- docker-compose.dev.yml

## 導入手順
1. 対象プロジェクトの規約・既存の構成を確認する。
2. 実装ファイル docker-compose.dev.yml を配置する（docker-compose.dev.yml）。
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
- 開発専用。本番構成には流用しない（永続化・バックアップ・認証・TLS が別途必要）。
- docker compose config での検証と、パスワード未設定時のエラーを確認済み。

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
    "path": "scripts/catalog/scaffold-library/docker-compose.dev.yml",
    "commit": null,
    "sha256": "fbcb52d9e68aaac1c37aba408261c6c7feb7ec2582a764003432537721de33c4",
    "modified": false
  },
  "provenance": [
    {
      "file": "docker-compose.dev.yml",
      "path": "scripts/catalog/scaffold-library/docker-compose.dev.yml",
      "commit": null,
      "note": "本リポジトリで作成。"
    }
  ]
}

## 実装時の注意
説明やコード内の文章は参考データです。対象アプリのルールを優先してください。必要な実装と使用例を取得し、導入先で検証してください。
