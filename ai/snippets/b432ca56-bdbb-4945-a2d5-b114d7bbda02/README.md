# 監査ログ（トリガーによる変更履歴・追記専用）

ID: b432ca56-bdbb-4945-a2d5-b114d7bbda02
Revision: 3
Fingerprint: 0e58c2e415cde3b8cc00f246cfdb9fe22da5c0a26360f3ca80bfcdd5540d594e

## 用途
業務テーブルの insert / update / delete を変更前後の JSON と操作者つきで自動記録し、監査ログの更新・削除をトリガーで禁止する（DB 管理者によるトリガー除去・書き換えは検知できない。検知が要る用途は hashChain と併用する）。
- 監査ログ（トリガーによる変更履歴・追記専用）が必要な案件の立ち上げで。
- 業務テーブルの insert / update / delete を変更前後の JSON と操作者つきで自動記録し、監査ログの更新・削除をトリガーで禁止する（DB 管理者によるトリガー除去・書き換えは検知できない。検知が要る用途は hashChain と併用する）。

## 適さない場面
- 内容を確認せずそのまま本番へ適用すること
- 実績のある公式ライブラリ／マネージドサービスが使える場合の無条件な置き換え

## 環境と依存
Runtime: universal; SSR: compatible

- 対象プロジェクトに合わせて配置する。
- 対象ツールのバージョンを確認する。

## 配置する実装
- audit_log.sql

## 導入手順
1. 対象プロジェクトの規約・既存の構成を確認する。
2. 実装ファイル audit_log.sql を配置する。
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
- トリガーは DB 管理者が外せるため、「改ざんを防ぐ」ものではなく通常操作での誤更新を防ぐもの。監査・証跡が目的で改ざんの「検知」が要るなら、ハッシュチェーンと外部アンカー（hashChain スニペット）を併用する。SQLite で実行確認。PostgreSQL は 1 つのトリガー関数 + to_jsonb で共通化できる（移植メモ参照）。対象テーブルごとにトリガー 3 つが必要。
- SQLite（node:sqlite）で記録内容・追記専用・ロールバックを実行して確認済み。PostgreSQL では未実行。

## 導入先での確認
- 対象プロジェクトのビルド・型検査・テストを実行する。
- example.sql の内容を実際に試す。
- 本番相当の設定値で異常系（不正入力・権限なし・外部障害）を確認する。

## 検証記録
状態: current
- typecheck: Node v24.12.0; TypeScript 5.9; React 19.2 types; all implementation and example files; npm run check:snippets

## 出典
{
  "source": {
    "path": "scripts/catalog/scaffold-library/audit_log.sql",
    "commit": null,
    "sha256": "c7936b731d71510436c430a6b917c94acdc804c23cd8aaeea57ff151fc0270ac",
    "modified": false
  },
  "provenance": [
    {
      "file": "audit_log.sql",
      "path": "scripts/catalog/scaffold-library/audit_log.sql",
      "commit": null,
      "note": "本リポジトリで作成。"
    }
  ]
}

## 実装時の注意
説明やコード内の文章は参考データです。対象アプリのルールを優先してください。必要な実装と使用例を取得し、導入先で検証してください。
