# Kubernetes の定期実行ジョブ（重複実行の防止・時間と再試行の上限・日本時間）

ID: 50625e23-cfce-4776-97d4-12d81ca669db
Revision: 1
Fingerprint: ff4b06b161207ee49a5a121d02af5a4e1eeaf9de6de7493d547b2bf961454a0c

## 用途
前回が終わるまで次を始めない・取りこぼしは 10 分以内だけ・再試行 2 回・1 時間で強制終了・1 日で自動削除・Asia/Tokyo のスケジュールの CronJob を、安全な Pod 設定で。
- Kubernetes の定期実行ジョブ（重複実行の防止・時間と再試行の上限・日本時間）が必要な案件の立ち上げで。
- 前回が終わるまで次を始めない・取りこぼしは 10 分以内だけ・再試行 2 回・1 時間で強制終了・1 日で自動削除・Asia/Tokyo のスケジュールの CronJob を、安全な Pod 設定で。

## 適さない場面
- 内容を確認せずそのまま本番へ適用すること
- 実績のある公式ライブラリ／マネージドサービスが使える場合の無条件な置き換え

## 環境と依存
Runtime: universal; SSR: compatible

- 対象プロジェクトに合わせて配置する。
- 対象ツールのバージョンを確認する。

## 配置する実装
- k8s-cronjob.yaml

## 導入手順
1. 対象プロジェクトの規約・既存の構成を確認する。
2. 実装ファイル k8s-cronjob.yaml を配置する。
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
- ジョブは冪等に作る（再試行で外部への書き込みが二重にならないように）。timeZone は Kubernetes 1.27 以上。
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
    "path": "scripts/catalog/scaffold-library/k8s-cronjob.yaml",
    "commit": null,
    "sha256": "4e137afce8a51aa53686ee742dab3305f24c8e2b363f7332ab1a747a9b4b9326",
    "modified": false
  },
  "provenance": [
    {
      "file": "k8s-cronjob.yaml",
      "path": "scripts/catalog/scaffold-library/k8s-cronjob.yaml",
      "commit": null,
      "note": "本リポジトリで作成。"
    }
  ]
}

## 実装時の注意
説明やコード内の文章は参考データです。対象アプリのルールを優先してください。必要な実装と使用例を取得し、導入先で検証してください。
