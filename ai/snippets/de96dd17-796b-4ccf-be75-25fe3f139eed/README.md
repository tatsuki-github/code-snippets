# 納品チェックリスト（成果物・品質・引き継ぎ・権利・検収）

ID: de96dd17-796b-4ccf-be75-25fe3f139eed
Revision: 1
Fingerprint: 50e5dd059b84140286a891ec308a5c2cdc978bf723375829e1e0a0f09fa97551

## 用途
成果物・品質確認・アカウント/秘密情報の引き継ぎ・OSS ライセンス・検収・請求・納品後フォローの確認表。
- 納品チェックリスト（成果物・品質・引き継ぎ・権利・検収）が必要な案件の立ち上げで。
- 成果物・品質確認・アカウント/秘密情報の引き継ぎ・OSS ライセンス・検収・請求・納品後フォローの確認表。

## 適さない場面
- 内容を確認せずそのまま本番へ適用すること
- 実績のある公式ライブラリ／マネージドサービスが使える場合の無条件な置き換え

## 環境と依存
Runtime: universal; SSR: compatible

- 対象プロジェクトに合わせて配置する。
- 対象ツールのバージョンを確認する。

## 配置する実装
- delivery-checklist.md

## 導入手順
1. 対象プロジェクトの規約・既存の構成を確認する。
2. 実装ファイル delivery-checklist.md を配置する。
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
- 契約書の条項（権利帰属・検収・契約不適合責任）は契約ごとに確認する（法務の助言ではない）。
- 節・チェック項目数と形式を静的テストで確認済み。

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
    "path": "scripts/catalog/scaffold-library/delivery-checklist.md",
    "commit": null,
    "sha256": "5e5cf295cf195b677e710b50a1a6a5833517d8d1c43cd54498fcc4be6a9a036c",
    "modified": false
  },
  "provenance": [
    {
      "file": "delivery-checklist.md",
      "path": "scripts/catalog/scaffold-library/delivery-checklist.md",
      "commit": null,
      "note": "本リポジトリで作成。"
    }
  ]
}

## 実装時の注意
説明やコード内の文章は参考データです。対象アプリのルールを優先してください。必要な実装と使用例を取得し、導入先で検証してください。
