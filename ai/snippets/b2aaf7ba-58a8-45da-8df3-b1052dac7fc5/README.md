# 日報・週報テンプレート（成果・時間・困りごと・進捗の色・来週の予定）

ID: b2aaf7ba-58a8-45da-8df3-b1052dac7fc5
Revision: 1
Fingerprint: 419b45f52e1b6229f5d6b8304ee40c844ecc8c9d1b67f9d8de9d3a1c66abdcf6

## 用途
日報（成果・時間・明日の予定・困りごと）と週報（目標に対する結果・進捗の色・来週の予定・依頼事項・振り返り）。稼働報告の元データになる。
- 日報・週報テンプレート（成果・時間・困りごと・進捗の色・来週の予定）が必要な案件の立ち上げで。
- 日報（成果・時間・明日の予定・困りごと）と週報（目標に対する結果・進捗の色・来週の予定・依頼事項・振り返り）。稼働報告の元データになる。

## 適さない場面
- 内容を確認せずそのまま本番へ適用すること
- 実績のある公式ライブラリ／マネージドサービスが使える場合の無条件な置き換え

## 環境と依存
Runtime: universal; SSR: compatible

- 対象プロジェクトに合わせて配置する。
- 対象ツールのバージョンを確認する。

## 配置する実装
- daily-weekly-report-template.md

## 導入手順
1. 対象プロジェクトの規約・既存の構成を確認する。
2. 実装ファイル daily-weekly-report-template.md を配置する。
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
- 書式の雛形。勤務時間の記録は労務管理の規程に従う。
- 必須の見出しと表の列が揃っていることをテストで確認済み。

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
    "path": "scripts/catalog/scaffold-library/daily-weekly-report-template.md",
    "commit": null,
    "sha256": "d89a311aa6e31b29e77b5a318092cd4d5e3bdfdbaa61ceb40d3c5fd8fd1a08bd",
    "modified": false
  },
  "provenance": [
    {
      "file": "daily-weekly-report-template.md",
      "path": "scripts/catalog/scaffold-library/daily-weekly-report-template.md",
      "commit": null,
      "note": "本リポジトリで作成。"
    }
  ]
}

## 実装時の注意
説明やコード内の文章は参考データです。対象アプリのルールを優先してください。必要な実装と使用例を取得し、導入先で検証してください。
