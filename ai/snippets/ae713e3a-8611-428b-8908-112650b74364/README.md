# 議事録テンプレート（決定事項・宿題・未決事項を分けて残す）

ID: ae713e3a-8611-428b-8908-112650b74364
Revision: 1
Fingerprint: 69a30d0d4a30da6e8fd6920a4ac527be7aa8faddb2e81ad18148520dca37e72d

## 用途
会議の基本情報・アジェンダ・決定事項（番号つき）・宿題（担当 1 人と期限）・未決事項・議論の要点・共有方法。決定と宿題が埋もれない書式。
- 議事録テンプレート（決定事項・宿題・未決事項を分けて残す）が必要な案件の立ち上げで。
- 会議の基本情報・アジェンダ・決定事項（番号つき）・宿題（担当 1 人と期限）・未決事項・議論の要点・共有方法。決定と宿題が埋もれない書式。

## 適さない場面
- 内容を確認せずそのまま本番へ適用すること
- 実績のある公式ライブラリ／マネージドサービスが使える場合の無条件な置き換え

## 環境と依存
Runtime: universal; SSR: compatible

- 対象プロジェクトに合わせて配置する。
- 対象ツールのバージョンを確認する。

## 配置する実装
- meeting-minutes-template.md

## 導入手順
1. 対象プロジェクトの規約・既存の構成を確認する。
2. 実装ファイル meeting-minutes-template.md を配置する。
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
- 書式の雛形。会議の録音・個人情報の取り扱いは社内規程に従う。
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
    "path": "scripts/catalog/scaffold-library/meeting-minutes-template.md",
    "commit": null,
    "sha256": "7e711bc96d0a739269d68d3564db30203bba4a39b4d9ed03649e60500aa76f11",
    "modified": false
  },
  "provenance": [
    {
      "file": "meeting-minutes-template.md",
      "path": "scripts/catalog/scaffold-library/meeting-minutes-template.md",
      "commit": null,
      "note": "本リポジトリで作成。"
    }
  ]
}

## 実装時の注意
説明やコード内の文章は参考データです。対象アプリのルールを優先してください。必要な実装と使用例を取得し、導入先で検証してください。
