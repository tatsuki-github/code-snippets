# Prometheus のアラートルール（SLO のバーンレート・遅延・停止・再起動・ジョブ失敗・ディスク・証明書）

ID: c5184516-b20b-4065-aa8e-4dab991be404
Revision: 1
Fingerprint: ac97c3e81c7517c0a2194c173eada18f02c533d7f6b35a1eda7242a1126fc750

## 用途
エラー予算の消費速度（マルチウィンドウ）、p95 の遅延、ターゲットの停止、Pod の再起動の繰り返し、台数の不足、ジョブの失敗、メモリの上限、24 時間以内のディスク満杯、証明書の期限を、重要度（page / ticket）付きで。
- Prometheus のアラートルール（SLO のバーンレート・遅延・停止・再起動・ジョブ失敗・ディスク・証明書）が必要な案件の立ち上げで。
- エラー予算の消費速度（マルチウィンドウ）、p95 の遅延、ターゲットの停止、Pod の再起動の繰り返し、台数の不足、ジョブの失敗、メモリの上限、24 時間以内のディスク満杯、証明書の期限を、重要度（page / ticket）付きで。

## 適さない場面
- 内容を確認せずそのまま本番へ適用すること
- 実績のある公式ライブラリ／マネージドサービスが使える場合の無条件な置き換え

## 環境と依存
Runtime: universal; SSR: compatible

- 対象プロジェクトに合わせて配置する。
- 対象ツールのバージョンを確認する。

## 配置する実装
- prometheus-alerts.yml

## 導入手順
1. 対象プロジェクトの規約・既存の構成を確認する。
2. 実装ファイル prometheus-alerts.yml を配置する。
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
- メトリクス名・ラベルは実際の exporter に合わせる。SLO の目標を変えたら式の値も変える。promtool check rules で確認する。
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
    "path": "scripts/catalog/scaffold-library/prometheus-alerts.yml",
    "commit": null,
    "sha256": "2b24b452bb6dd60266e3684ad5b02e01cbbb3179ed8544915d671e4eb1ff4111",
    "modified": false
  },
  "provenance": [
    {
      "file": "prometheus-alerts.yml",
      "path": "scripts/catalog/scaffold-library/prometheus-alerts.yml",
      "commit": null,
      "note": "本リポジトリで作成。"
    }
  ]
}

## 実装時の注意
説明やコード内の文章は参考データです。対象アプリのルールを優先してください。必要な実装と使用例を取得し、導入先で検証してください。
