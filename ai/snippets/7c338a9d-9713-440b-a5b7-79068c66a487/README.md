# 障害報告書テンプレート（影響・時系列・原因・再発防止を分けて書くポストモーテム）

ID: 7c338a9d-9713-440b-a5b7-79068c66a487
Revision: 1
Fingerprint: 4f76914068145513268c0c6896287d2258c0366557150cae62e3942f9fee5736

## 用途
概要・重大度・影響・時系列・直接の原因と根本原因（なぜなぜ）・うまくいったこと・再発防止策（種類・担当・期限）。非難しない書き方の指針つき。
- 障害報告書テンプレート（影響・時系列・原因・再発防止を分けて書くポストモーテム）が必要な案件の立ち上げで。
- 概要・重大度・影響・時系列・直接の原因と根本原因（なぜなぜ）・うまくいったこと・再発防止策（種類・担当・期限）。非難しない書き方の指針つき。

## 適さない場面
- 内容を確認せずそのまま本番へ適用すること
- 実績のある公式ライブラリ／マネージドサービスが使える場合の無条件な置き換え

## 環境と依存
Runtime: universal; SSR: compatible

- 対象プロジェクトに合わせて配置する。
- 対象ツールのバージョンを確認する。

## 配置する実装
- incident-report-template.md

## 導入手順
1. 対象プロジェクトの規約・既存の構成を確認する。
2. 実装ファイル incident-report-template.md を配置する。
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
- 書式の雛形。顧客へ出す版では内部の人名・生ログ・セキュリティ上の詳細を除く。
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
    "path": "scripts/catalog/scaffold-library/incident-report-template.md",
    "commit": null,
    "sha256": "68d59fff4eacd369550a0a25c749e31b3bac23691a41b5843cb6c405f9bedd8c",
    "modified": false
  },
  "provenance": [
    {
      "file": "incident-report-template.md",
      "path": "scripts/catalog/scaffold-library/incident-report-template.md",
      "commit": null,
      "note": "本リポジトリで作成。"
    }
  ]
}

## 実装時の注意
説明やコード内の文章は参考データです。対象アプリのルールを優先してください。必要な実装と使用例を取得し、導入先で検証してください。
