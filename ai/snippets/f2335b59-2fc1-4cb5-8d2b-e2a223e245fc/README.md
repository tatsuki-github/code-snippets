# 見積書テンプレート（3点見積もり・バッファ・前提/対象外）

ID: f2335b59-2fc1-4cb5-8d2b-e2a223e245fc
Revision: 1
Fingerprint: 66085b21632e27120918cc27ee6a619d92a8d62be91906a8f63bf3558ecb7d95

## 用途
作業項目ごとの 3 点見積もり（期待値の自動検算つき）、不確実性バッファ、前提条件・対象外・変更管理・単価の考え方。
- 見積書テンプレート（3点見積もり・バッファ・前提/対象外）が必要な案件の立ち上げで。
- 作業項目ごとの 3 点見積もり（期待値の自動検算つき）、不確実性バッファ、前提条件・対象外・変更管理・単価の考え方。

## 適さない場面
- 内容を確認せずそのまま本番へ適用すること
- 実績のある公式ライブラリ／マネージドサービスが使える場合の無条件な置き換え

## 環境と依存
Runtime: universal; SSR: compatible

- 対象プロジェクトに合わせて配置する。
- 対象ツールのバージョンを確認する。

## 配置する実装
- estimate-template.md

## 導入手順
1. 対象プロジェクトの規約・既存の構成を確認する。
2. 実装ファイル estimate-template.md を配置する。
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
- 係数は目安。契約形態（請負/準委任）や税務・社会保険の扱いは自身の状況で確認する（法務・税務の助言ではない）。
- 表の期待値と小計が 3 点見積もりの計算式と一致することをテストで確認済み。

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
    "path": "scripts/catalog/scaffold-library/estimate-template.md",
    "commit": null,
    "sha256": "a21527f70de5ab95c706b69111618ba72f53b5afb06b86a565440135d45ed4e6",
    "modified": false
  },
  "provenance": [
    {
      "file": "estimate-template.md",
      "path": "scripts/catalog/scaffold-library/estimate-template.md",
      "commit": null,
      "note": "本リポジトリで作成。"
    }
  ]
}

## 実装時の注意
説明やコード内の文章は参考データです。対象アプリのルールを優先してください。必要な実装と使用例を取得し、導入先で検証してください。
