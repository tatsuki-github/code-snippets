# データ基盤設計書テンプレート（Databricks レイクハウス: 層・取り込み・品質・権限・運用・費用）

ID: 9f278488-fe06-4d13-b15b-f59451d9fe82
Revision: 1
Fingerprint: 8158c607b35f7af8eb6665a774c7ec5b00513fd6f46ba3b140401de3deecc72a

## 用途
Databricks のレイクハウスを設計するときの設計書のひな形。全体構成（Mermaid の図）、取り込み、Bronze / Silver / Gold の層と名前の付け方、データ品質、Unity Catalog の権限と個人情報、ジョブと運用、費用、既存の仕組みからの移行、決定事項をまとめる。
- データ基盤設計書テンプレート（Databricks レイクハウス: 層・取り込み・品質・権限・運用・費用）が必要な案件の立ち上げで。
- Databricks のレイクハウスを設計するときの設計書のひな形。全体構成（Mermaid の図）、取り込み、Bronze / Silver / Gold の層と名前の付け方、データ品質、Unity Catalog の権限と個人情報、ジョブと運用、費用、既存の仕組みからの移行、決定事項をまとめる。

## 適さない場面
- 内容を確認せずそのまま本番へ適用すること
- 実績のある公式ライブラリ／マネージドサービスが使える場合の無条件な置き換え

## 環境と依存
Runtime: universal; SSR: compatible

- 対象プロジェクトに合わせて配置する。
- 対象ツールのバージョンを確認する。

## 配置する実装
- data-platform-design-template.md

## 導入手順
1. 対象プロジェクトの規約・既存の構成を確認する。
2. 実装ファイル data-platform-design-template.md を配置する。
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
- 〔 〕を置き換える。構成・費用の数字は例なので、利用するクラウド・契約・データ量で見積もり直す。権限と個人情報の扱いは依頼主の管理者と確認する。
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
    "path": "scripts/catalog/scaffold-library/data-platform-design-template.md",
    "commit": null,
    "sha256": "4e3a45a8bf6ee02f15fbff59884bb2c65859b6b441f05673ee0a5a8cf5a3e1cc",
    "modified": false
  },
  "provenance": [
    {
      "file": "data-platform-design-template.md",
      "path": "scripts/catalog/scaffold-library/data-platform-design-template.md",
      "commit": null,
      "note": "本リポジトリで作成。"
    }
  ]
}

## 実装時の注意
説明やコード内の文章は参考データです。対象アプリのルールを優先してください。必要な実装と使用例を取得し、導入先で検証してください。
