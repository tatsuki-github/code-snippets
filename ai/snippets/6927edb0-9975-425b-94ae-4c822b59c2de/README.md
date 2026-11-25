# AWS の費用の見張り（月の予算の実績と予測・サービス別の予算・異常な支出の検知）

ID: 6927edb0-9975-425b-94ae-4c822b59c2de
Revision: 1
Fingerprint: e4876e7034180f70e05f4ed7c4e6cf89289e3d9bb0160f64fd015ac104f1e174

## 用途
月の予算の実績 80% / 100% と月末の予測 100%、サービス別の予算、Cost Anomaly Detection によるサービスごとの異常な支出を、メールと SNS（Slack 連携）へ通知する。
- AWS の費用の見張り（月の予算の実績と予測・サービス別の予算・異常な支出の検知）が必要な案件の立ち上げで。
- 月の予算の実績 80% / 100% と月末の予測 100%、サービス別の予算、Cost Anomaly Detection によるサービスごとの異常な支出を、メールと SNS（Slack 連携）へ通知する。

## 適さない場面
- 内容を確認せずそのまま本番へ適用すること
- 実績のある公式ライブラリ／マネージドサービスが使える場合の無条件な置き換え

## 環境と依存
Runtime: universal; SSR: compatible

- 対象プロジェクトに合わせて配置する。
- 対象ツールのバージョンを確認する。

## 配置する実装
- aws-budget-alerts.tf

## 導入手順
1. 対象プロジェクトの規約・既存の構成を確認する。
2. 実装ファイル aws-budget-alerts.tf を配置する。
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
- 通知には費用の確定の遅れがある。予算を超えても AWS は止めない。管理アカウントに作ると組織全体を見張れる。
- terraform fmt と構造を静的テストで確認済み。terraform validate・実際の作成は未確認。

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
    "path": "scripts/catalog/scaffold-library/aws-budget-alerts.tf",
    "commit": null,
    "sha256": "00670a890c73027a079c8077dd5facb3a2e9ccac89c929fac5f8b136d1877094",
    "modified": false
  },
  "provenance": [
    {
      "file": "aws-budget-alerts.tf",
      "path": "scripts/catalog/scaffold-library/aws-budget-alerts.tf",
      "commit": null,
      "note": "本リポジトリで作成。"
    }
  ]
}

## 実装時の注意
説明やコード内の文章は参考データです。対象アプリのルールを優先してください。必要な実装と使用例を取得し、導入先で検証してください。
