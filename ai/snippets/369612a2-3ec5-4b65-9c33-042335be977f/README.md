# 稟議書・決裁申請テンプレート（結論先出し・選択肢の比較・費用対効果・決裁ルート）

ID: 369612a2-3ec5-4b65-9c33-042335be977f
Revision: 1
Fingerprint: 4d3de953ee72e0ca211fbee8c58554eed9c55bd24e151cfd4532bfd310fec3ef

## 用途
依頼したいことを 1 つに絞った要点、背景、選択肢の比較（現状維持を含む）、費用と効果と回収期間、リスクと法令の確認、決裁ルート。
- 稟議書・決裁申請テンプレート（結論先出し・選択肢の比較・費用対効果・決裁ルート）が必要な案件の立ち上げで。
- 依頼したいことを 1 つに絞った要点、背景、選択肢の比較（現状維持を含む）、費用と効果と回収期間、リスクと法令の確認、決裁ルート。

## 適さない場面
- 内容を確認せずそのまま本番へ適用すること
- 実績のある公式ライブラリ／マネージドサービスが使える場合の無条件な置き換え

## 環境と依存
Runtime: universal; SSR: compatible

- 対象プロジェクトに合わせて配置する。
- 対象ツールのバージョンを確認する。

## 配置する実装
- ringi-request-template.md

## 導入手順
1. 対象プロジェクトの規約・既存の構成を確認する。
2. 実装ファイル ringi-request-template.md を配置する。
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
- 書式の雛形。決裁の権限・金額の基準は組織の規程に従う。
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
    "path": "scripts/catalog/scaffold-library/ringi-request-template.md",
    "commit": null,
    "sha256": "7c80710b9dca06fe5bedf0e65289de712f51c6f7bccc966c630be713d5b65cb3",
    "modified": false
  },
  "provenance": [
    {
      "file": "ringi-request-template.md",
      "path": "scripts/catalog/scaffold-library/ringi-request-template.md",
      "commit": null,
      "note": "本リポジトリで作成。"
    }
  ]
}

## 実装時の注意
説明やコード内の文章は参考データです。対象アプリのルールを優先してください。必要な実装と使用例を取得し、導入先で検証してください。
