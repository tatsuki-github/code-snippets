# PostgreSQL のバックアップスクリプト（pg_dump・中身の検査・S3 へ保存・世代管理・復元の確認）

ID: bcae72ce-2df5-4d91-bfd1-f37d3ff6db46
Revision: 1
Fingerprint: 53867018550eb76599d909cce64c388a3f2283b005f077d4b3cb578987a92283

## 用途
pg_dump（カスタム形式）を作り、pg_restore --list で読めることを確かめ、SHA-256 と一緒に S3 互換ストレージへ保存し、保存期間を過ぎたものを消す。同時実行の防止・失敗時の後片付け・一時 DB への復元の確認つき。
- PostgreSQL のバックアップスクリプト（pg_dump・中身の検査・S3 へ保存・世代管理・復元の確認）が必要な案件の立ち上げで。
- pg_dump（カスタム形式）を作り、pg_restore --list で読めることを確かめ、SHA-256 と一緒に S3 互換ストレージへ保存し、保存期間を過ぎたものを消す。同時実行の防止・失敗時の後片付け・一時 DB への復元の確認つき。

## 適さない場面
- 内容を確認せずそのまま本番へ適用すること
- 実績のある公式ライブラリ／マネージドサービスが使える場合の無条件な置き換え

## 環境と依存
Runtime: universal; SSR: compatible

- 対象プロジェクトに合わせて配置する。
- 対象ツールのバージョンを確認する。

## 配置する実装
- pg-backup.sh

## 導入手順
1. 対象プロジェクトの規約・既存の構成を確認する。
2. 実装ファイル pg-backup.sh を配置する。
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
- 復元できることを定期的に確かめる（--verify-restore）。S3 側でもバージョニングと Object Lock を設定する。マネージド DB では自動バックアップと PITR を主にする。
- bash -n の構文検査と、入力の誤り（未指定・不正なバケット名・保存日数）で DB に触る前に止まることをテストで確認済み。実際の DB・S3 での実行は未確認。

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
    "path": "scripts/catalog/scaffold-library/pg-backup.sh",
    "commit": null,
    "sha256": "5d0b3bf7e16438e9628cb31ce4d4c568e2091c20b84592b8c6da17116c086ab8",
    "modified": false
  },
  "provenance": [
    {
      "file": "pg-backup.sh",
      "path": "scripts/catalog/scaffold-library/pg-backup.sh",
      "commit": null,
      "note": "本リポジトリで作成。"
    }
  ]
}

## 実装時の注意
説明やコード内の文章は参考データです。対象アプリのルールを優先してください。必要な実装と使用例を取得し、導入先で検証してください。
