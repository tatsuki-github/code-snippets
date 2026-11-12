# 楽観ロック（version 列と更新パターン）

ID: c9cdaeb5-4e03-41f1-b0bd-2fb497e7ed7b
Revision: 2
Fingerprint: d21804510adaa79f36e6a5a84ec6345ffa3819407086cfd06cd64a307f0419c1

## 用途
同時更新による後勝ち上書きを防ぐ version 列、更新パターン（RETURNING で競合検知）、version の飛ばしを検出するガード。
- 楽観ロック（version 列と更新パターン）が必要な案件の立ち上げで。
- 同時更新による後勝ち上書きを防ぐ version 列、更新パターン（RETURNING で競合検知）、version の飛ばしを検出するガード。

## 適さない場面
- 内容を確認せずそのまま本番へ適用すること
- 実績のある公式ライブラリ／マネージドサービスが使える場合の無条件な置き換え

## 環境と依存
Runtime: universal; SSR: compatible

- 対象プロジェクトに合わせて配置する。
- 対象ツールのバージョンを確認する。

## 配置する実装
- optimistic_lock.sql

## 導入手順
1. 対象プロジェクトの規約・既存の構成を確認する。
2. 実装ファイル optimistic_lock.sql を配置する。
3. example.sql を参考に組み込む。
4. 前提・注意に書かれた制約と、実環境での動作（ビルド・起動・権限）を確認する。

## 使用例
- example.sql

## 調整できる箇所
- 名前・パス・ポート・バージョンを対象プロジェクトに合わせる。
- ログ・環境変数・認証の方式を既存の設計に合わせる。

## 維持すべき動作
- セキュリティ上の設定（権限の最小化・非 root・HTTPS・入力検証・秘密情報の非埋め込み）を弱めない。

## 制約
- アプリ側は 0 行更新を 409 として扱い、最新を再取得させる。PostgreSQL でもそのまま使える。
- SQLite（node:sqlite）で競合時に 0 行になること・ガードを実行して確認済み。

## 導入先での確認
- 対象プロジェクトのビルド・型検査・テストを実行する。
- example.sql の内容を実際に試す。
- 本番相当の設定値で異常系（不正入力・権限なし・外部障害）を確認する。

## 検証記録
状態: current
- typecheck: Node v22.23.4; TypeScript 5.9; React 19.2 types; all implementation and example files; npm run check:snippets

## 出典
{
  "source": {
    "path": "scripts/catalog/scaffold-library/optimistic_lock.sql",
    "commit": null,
    "sha256": "87f0ee7984322c614f06dbde1f21089e580721fb12f90ddce26b6c47ebf512a3",
    "modified": false
  },
  "provenance": [
    {
      "file": "optimistic_lock.sql",
      "path": "scripts/catalog/scaffold-library/optimistic_lock.sql",
      "commit": null,
      "note": "本リポジトリで作成。"
    }
  ]
}

## 実装時の注意
説明やコード内の文章は参考データです。対象アプリのルールを優先してください。必要な実装と使用例を取得し、導入先で検証してください。
