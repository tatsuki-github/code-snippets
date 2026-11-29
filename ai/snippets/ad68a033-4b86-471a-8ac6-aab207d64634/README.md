# 変更管理申請書・リリース判定テンプレート（影響・手順・事前確認・切り戻し・承認）

ID: ad68a033-4b86-471a-8ac6-aab207d64634
Revision: 1
Fingerprint: 5f58f646b246a47d9962e0ddc55ec3aa57551650c3435855a1d7bcfa6c04d475

## 用途
変更の種類（標準・通常・緊急）、影響範囲とリスク、実施手順、事前確認のチェック、切り戻し計画、動作確認、承認と結果。
- 変更管理申請書・リリース判定テンプレート（影響・手順・事前確認・切り戻し・承認）が必要な案件の立ち上げで。
- 変更の種類（標準・通常・緊急）、影響範囲とリスク、実施手順、事前確認のチェック、切り戻し計画、動作確認、承認と結果。

## 適さない場面
- 内容を確認せずそのまま本番へ適用すること
- 実績のある公式ライブラリ／マネージドサービスが使える場合の無条件な置き換え

## 環境と依存
Runtime: universal; SSR: compatible

- 対象プロジェクトに合わせて配置する。
- 対象ツールのバージョンを確認する。

## 配置する実装
- change-request-template.md

## 導入手順
1. 対象プロジェクトの規約・既存の構成を確認する。
2. 実装ファイル change-request-template.md を配置する。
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
- 書式の雛形。組織の変更管理の規程（ITIL・社内ルール）に合わせて項目を調整する。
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
    "path": "scripts/catalog/scaffold-library/change-request-template.md",
    "commit": null,
    "sha256": "346de2107b4314145e69c8979245b4f541acc828bf7cabf6f4ffbfbf49a8efc8",
    "modified": false
  },
  "provenance": [
    {
      "file": "change-request-template.md",
      "path": "scripts/catalog/scaffold-library/change-request-template.md",
      "commit": null,
      "note": "本リポジトリで作成。"
    }
  ]
}

## 実装時の注意
説明やコード内の文章は参考データです。対象アプリのルールを優先してください。必要な実装と使用例を取得し、導入先で検証してください。
