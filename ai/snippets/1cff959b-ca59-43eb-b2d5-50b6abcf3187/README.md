# GitHub Actions: Node.js の CI（lint・型・テスト・ビルド）

ID: 1cff959b-ca59-43eb-b2d5-50b6abcf3187
Revision: 1
Fingerprint: a075e79389e53eedbc339c97e18cc33277aaf55bc8e5531dca1119c1e258d61f

## 用途
push / PR で lint・型検査・テスト・ビルドを Node 20/22 で実行する。権限は読み取りのみ・並行実行の制御・タイムアウト付き。
- GitHub Actions: Node.js の CI（lint・型・テスト・ビルド）が必要な案件の立ち上げで。
- push / PR で lint・型検査・テスト・ビルドを Node 20/22 で実行する。権限は読み取りのみ・並行実行の制御・タイムアウト付き。

## 適さない場面
- 内容を確認せずそのまま本番へ適用すること
- 実績のある公式ライブラリ／マネージドサービスが使える場合の無条件な置き換え

## 環境と依存
Runtime: universal; SSR: compatible

- 配置先: .github/workflows/ci.yml
- 対象ツールのバージョンを確認する。

## 配置する実装
- ci-node.yml

## 導入手順
1. 対象プロジェクトの規約・既存の構成を確認する。
2. 実装ファイル ci-node.yml を配置する（.github/workflows/ci.yml）。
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
- package.json のスクリプト名に合わせる。実際の GitHub 上での実行は未確認（YAML 構造と安全設定は静的に検証）。
- YAML 構造・権限・タイムアウト・アクションのバージョン固定を静的テストで確認済み。GitHub 上での実行は未確認。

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
    "path": "scripts/catalog/scaffold-library/ci-node.yml",
    "commit": null,
    "sha256": "f4d5c5fe760e78552db50c41c83f2e6b31aa993b31d6252373a542c0dea70282",
    "modified": false
  },
  "provenance": [
    {
      "file": "ci-node.yml",
      "path": "scripts/catalog/scaffold-library/ci-node.yml",
      "commit": null,
      "note": "本リポジトリで作成。"
    }
  ]
}

## 実装時の注意
説明やコード内の文章は参考データです。対象アプリのルールを優先してください。必要な実装と使用例を取得し、導入先で検証してください。
