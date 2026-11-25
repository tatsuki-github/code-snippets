# Kustomize の共通部分と環境ごとの差分（本番の台数・イメージ・ドメイン）

ID: d38486c9-9d56-4428-8204-f8f7a19dd14a
Revision: 1
Fingerprint: 98e5bfb91de1d693317635bed0ca34efc0ef88fc67a5ed2f018bf9702e3134aa

## 用途
共通のマニフェストに名前空間・共通ラベル・イメージ・設定（中身のハッシュ付き ConfigMap）をまとめ、環境ごとの差分（台数・イメージのダイジェスト・ドメイン・設定値）を重ねる構成。
- Kustomize の共通部分と環境ごとの差分（本番の台数・イメージ・ドメイン）が必要な案件の立ち上げで。
- 共通のマニフェストに名前空間・共通ラベル・イメージ・設定（中身のハッシュ付き ConfigMap）をまとめ、環境ごとの差分（台数・イメージのダイジェスト・ドメイン・設定値）を重ねる構成。

## 適さない場面
- 内容を確認せずそのまま本番へ適用すること
- 実績のある公式ライブラリ／マネージドサービスが使える場合の無条件な置き換え

## 環境と依存
Runtime: universal; SSR: compatible

- 対象プロジェクトに合わせて配置する。
- 対象ツールのバージョンを確認する。

## 配置する実装
- kustomization.yaml

## 導入手順
1. 対象プロジェクトの規約・既存の構成を確認する。
2. 実装ファイル kustomization.yaml を配置する。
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
- 秘密は configMapGenerator に入れない（External Secrets などで管理）。
- kubectl kustomize で組み立てられることと、設定のハッシュ付きの名前が参照に反映されることをテストで確認済み。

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
    "path": "scripts/catalog/scaffold-library/kustomization.yaml",
    "commit": null,
    "sha256": "c2bfbe251c6ac4f52efcf0269802237bab07ec23cd361c5e5e1c7126b7498f38",
    "modified": false
  },
  "provenance": [
    {
      "file": "kustomization.yaml",
      "path": "scripts/catalog/scaffold-library/kustomization.yaml",
      "commit": null,
      "note": "本リポジトリで作成。"
    }
  ]
}

## 実装時の注意
説明やコード内の文章は参考データです。対象アプリのルールを優先してください。必要な実装と使用例を取得し、導入先で検証してください。
