# Kubernetes の Web アプリ一式（Deployment・Service・HPA・PDB・NetworkPolicy・Ingress・安全な既定値）

ID: 01c2543f-4f13-4318-b5b2-0e2dd2e7c993
Revision: 1
Fingerprint: 06fc8c7b18036473e0dbcc0a5ab5d49e956ae2787c1646c6a5093832ef8b7648

## 用途
非 root・読み取り専用・ケーパビリティなし・seccomp・トークンを載せない Pod、ゾーン分散・止めないローリング更新・停止前の猶予、3 種のプローブ、CPU の HPA と PDB、受信と送信を絞る NetworkPolicy、TLS の Ingress を 1 ファイルで。
- Kubernetes の Web アプリ一式（Deployment・Service・HPA・PDB・NetworkPolicy・Ingress・安全な既定値）が必要な案件の立ち上げで。
- 非 root・読み取り専用・ケーパビリティなし・seccomp・トークンを載せない Pod、ゾーン分散・止めないローリング更新・停止前の猶予、3 種のプローブ、CPU の HPA と PDB、受信と送信を絞る NetworkPolicy、TLS の Ingress を 1 ファイルで。

## 適さない場面
- 内容を確認せずそのまま本番へ適用すること
- 実績のある公式ライブラリ／マネージドサービスが使える場合の無条件な置き換え

## 環境と依存
Runtime: universal; SSR: compatible

- 対象プロジェクトに合わせて配置する。
- 対象ツールのバージョンを確認する。

## 配置する実装
- k8s-app.yaml

## 導入手順
1. 対象プロジェクトの規約・既存の構成を確認する。
2. 実装ファイル k8s-app.yaml を配置する。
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
- 名前・イメージのダイジェスト・ドメイン・資源の値を置き換える。NetworkPolicy は CNI が対応している場合だけ効く。preStop.sleep は Kubernetes 1.30 以上。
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
    "path": "scripts/catalog/scaffold-library/k8s-app.yaml",
    "commit": null,
    "sha256": "24dd0d9ff88c7220bc9a3cd295a384ec8ef8f96172581c5434cd6737ccc1d8a3",
    "modified": false
  },
  "provenance": [
    {
      "file": "k8s-app.yaml",
      "path": "scripts/catalog/scaffold-library/k8s-app.yaml",
      "commit": null,
      "note": "本リポジトリで作成。"
    }
  ]
}

## 実装時の注意
説明やコード内の文章は参考データです。対象アプリのルールを優先してください。必要な実装と使用例を取得し、導入先で検証してください。
