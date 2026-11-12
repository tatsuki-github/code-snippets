# 基本設計書テンプレート（構成・画面・データ・API・権限・例外・運用）

ID: ccde8f3a-ae71-4f21-81a3-444ec5e58e60
Revision: 1
Fingerprint: 8d9e1d92e17691d533996b8daecd17e546739032f8737b0f53e34561d2e0d50f

## 用途
システム構成（Mermaid の図）、画面、データ（ER 図）、API、権限の表、外部連携・バッチ、例外処理、セキュリティ、運用・監視、設計上の決定と未決事項をまとめる基本設計書のひな形。
- 基本設計書テンプレート（構成・画面・データ・API・権限・例外・運用）が必要な案件の立ち上げで。
- システム構成（Mermaid の図）、画面、データ（ER 図）、API、権限の表、外部連携・バッチ、例外処理、セキュリティ、運用・監視、設計上の決定と未決事項をまとめる基本設計書のひな形。

## 適さない場面
- 内容を確認せずそのまま本番へ適用すること
- 実績のある公式ライブラリ／マネージドサービスが使える場合の無条件な置き換え

## 環境と依存
Runtime: universal; SSR: compatible

- 対象プロジェクトに合わせて配置する。
- 対象ツールのバージョンを確認する。

## 配置する実装
- basic-design-template.md

## 導入手順
1. 対象プロジェクトの規約・既存の構成を確認する。
2. 実装ファイル basic-design-template.md を配置する。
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
- 〔 〕を置き換える。図の Mermaid は例なので、実際の構成に書き換える。ER 図とテーブル定義はスキーマの SQL から生成すると実装とずれにくい。
- 節の構成・表の列数・Mermaid のコードブロックの対応を静的テストで確認済み。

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
    "path": "scripts/catalog/scaffold-library/basic-design-template.md",
    "commit": null,
    "sha256": "4a9af75222ff57311d1afe8e4470b5aa1865c380a82eb444ea1bd61ef278a6ac",
    "modified": false
  },
  "provenance": [
    {
      "file": "basic-design-template.md",
      "path": "scripts/catalog/scaffold-library/basic-design-template.md",
      "commit": null,
      "note": "本リポジトリで作成。"
    }
  ]
}

## 実装時の注意
説明やコード内の文章は参考データです。対象アプリのルールを優先してください。必要な実装と使用例を取得し、導入先で検証してください。
