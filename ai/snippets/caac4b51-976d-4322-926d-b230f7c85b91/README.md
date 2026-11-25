# OpenTelemetry Collector の設定（OTLP の受信・個人情報の削除・tail sampling・送信）

ID: caac4b51-976d-4322-926d-b230f7c85b91
Revision: 1
Fingerprint: 6ab4b014cdff5248b7f32b0663f98faeab5308b7d4508eae8e70bd21f29e169e

## 用途
OTLP でトレース・メトリクス・ログを受け、メモリの上限・秘密と個人情報の属性の削除 / ハッシュ化・URL のクエリの削除・環境名の付与・エラーと遅いトレースを残す tail sampling・まとめた送信（再試行とキュー）を行う。
- OpenTelemetry Collector の設定（OTLP の受信・個人情報の削除・tail sampling・送信）が必要な案件の立ち上げで。
- OTLP でトレース・メトリクス・ログを受け、メモリの上限・秘密と個人情報の属性の削除 / ハッシュ化・URL のクエリの削除・環境名の付与・エラーと遅いトレースを残す tail sampling・まとめた送信（再試行とキュー）を行う。

## 適さない場面
- 内容を確認せずそのまま本番へ適用すること
- 実績のある公式ライブラリ／マネージドサービスが使える場合の無条件な置き換え

## 環境と依存
Runtime: universal; SSR: compatible

- 対象プロジェクトに合わせて配置する。
- 対象ツールのバージョンを確認する。

## 配置する実装
- otel-collector.yaml

## 導入手順
1. 対象プロジェクトの規約・既存の構成を確認する。
2. 実装ファイル otel-collector.yaml を配置する。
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
- contrib のディストリビューションが前提。版ごとに設定項目が変わるので、使う版で validate する。tail sampling を複数台にするなら trace ID で振り分ける。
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
    "path": "scripts/catalog/scaffold-library/otel-collector.yaml",
    "commit": null,
    "sha256": "a9b47126fb43fa409970504e0f0f74daa17ddf3b0e9aa47c358d1a0822187559",
    "modified": false
  },
  "provenance": [
    {
      "file": "otel-collector.yaml",
      "path": "scripts/catalog/scaffold-library/otel-collector.yaml",
      "commit": null,
      "note": "本リポジトリで作成。"
    }
  ]
}

## 実装時の注意
説明やコード内の文章は参考データです。対象アプリのルールを優先してください。必要な実装と使用例を取得し、導入先で検証してください。
