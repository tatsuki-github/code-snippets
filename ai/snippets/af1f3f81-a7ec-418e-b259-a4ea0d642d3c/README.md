# Argo CD の Application と AppProject（GitOps の自動同期・自己修復・範囲の制限）

ID: af1f3f81-a7ec-418e-b259-a4ea0d642d3c
Revision: 1
Fingerprint: 11612a82bfa5268c8db855c65ab0cf363144f3edc17f4f5ce40d92a52bc0c182

## 用途
Git の Kustomize の本番用をクラスターへ自動で反映し、手の変更は戻し（selfHeal）、消したリソースは削除し（prune）、空の同期は止める。AppProject でリポジトリ・名前空間・リソースの種類を絞り、HPA の台数は差分にしない。
- Argo CD の Application と AppProject（GitOps の自動同期・自己修復・範囲の制限）が必要な案件の立ち上げで。
- Git の Kustomize の本番用をクラスターへ自動で反映し、手の変更は戻し（selfHeal）、消したリソースは削除し（prune）、空の同期は止める。AppProject でリポジトリ・名前空間・リソースの種類を絞り、HPA の台数は差分にしない。

## 適さない場面
- 内容を確認せずそのまま本番へ適用すること
- 実績のある公式ライブラリ／マネージドサービスが使える場合の無条件な置き換え

## 環境と依存
Runtime: universal; SSR: compatible

- 対象プロジェクトに合わせて配置する。
- 対象ツールのバージョンを確認する。

## 配置する実装
- argocd-application.yaml

## 導入手順
1. 対象プロジェクトの規約・既存の構成を確認する。
2. 実装ファイル argocd-application.yaml を配置する。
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
- prune は Git から消したものを本当に消す。最初は差分を確認してから有効にする。
- 構造と安全設定を静的テスト（tests/scaffold-ops.test.ts）で確認済み。実環境への適用は未確認。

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
    "path": "scripts/catalog/scaffold-library/argocd-application.yaml",
    "commit": null,
    "sha256": "5923d3ef65bab2c9fbe8e0fc6d33ebe524d783129dbe66f684695e0e0483b1c3",
    "modified": false
  },
  "provenance": [
    {
      "file": "argocd-application.yaml",
      "path": "scripts/catalog/scaffold-library/argocd-application.yaml",
      "commit": null,
      "note": "本リポジトリで作成。"
    }
  ]
}

## 実装時の注意
説明やコード内の文章は参考データです。対象アプリのルールを優先してください。必要な実装と使用例を取得し、導入先で検証してください。
