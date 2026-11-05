# Dependabot 設定（npm・Actions・Docker を週次更新）

ID: f049ae21-b1e0-4129-a71f-1b7c56b671a7
Revision: 1
Fingerprint: 1b97defc3fd67edd631d89ac09d5dcf05c822c9e8c2477927184ebc3fa4fc5db

## 用途
依存関係の更新 PR を週次で自動作成し、マイナー/パッチをまとめる。
- Dependabot 設定（npm・Actions・Docker を週次更新）が必要な案件の立ち上げで。
- 依存関係の更新 PR を週次で自動作成し、マイナー/パッチをまとめる。

## 適さない場面
- 内容を確認せずそのまま本番へ適用すること
- 実績のある公式ライブラリ／マネージドサービスが使える場合の無条件な置き換え

## 環境と依存
Runtime: universal; SSR: compatible

- 配置先: .github/dependabot.yml
- 対象ツールのバージョンを確認する。

## 配置する実装
- dependabot.yml

## 導入手順
1. 対象プロジェクトの規約・既存の構成を確認する。
2. 実装ファイル dependabot.yml を配置する（.github/dependabot.yml）。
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
- 使わないエコシステムは削除する。更新 PR は CI が通ることを確認してからマージする。
- YAML 構造を静的テストで確認済み。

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
    "path": "scripts/catalog/scaffold-library/dependabot.yml",
    "commit": null,
    "sha256": "24f7f4306bb93297e6a27b38ea808ea133262879821f09f6ee4be87b4c5d329d",
    "modified": false
  },
  "provenance": [
    {
      "file": "dependabot.yml",
      "path": "scripts/catalog/scaffold-library/dependabot.yml",
      "commit": null,
      "note": "本リポジトリで作成。"
    }
  ]
}

## 実装時の注意
説明やコード内の文章は参考データです。対象アプリのルールを優先してください。必要な実装と使用例を取得し、導入先で検証してください。
