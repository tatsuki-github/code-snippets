# Renovate の設定（依存関係の自動更新・まとめ・自動マージ・脆弱性はすぐ）

ID: 8f610734-8862-45a1-944b-2abff6b33a9d
Revision: 1
Fingerprint: df24048a6fd8460af55d3656f42c23888196d8327c675676e07124415146e9fd

## 用途
週の初めにまとめて更新の PR を作り、開発用の非メジャー更新だけ自動マージ、本番のメジャー更新はレビュー必須、Actions はハッシュ、Docker はダイジェストで固定、公開直後の版は 3 日待ち、脆弱性の修正はすぐ。
- Renovate の設定（依存関係の自動更新・まとめ・自動マージ・脆弱性はすぐ）が必要な案件の立ち上げで。
- 週の初めにまとめて更新の PR を作り、開発用の非メジャー更新だけ自動マージ、本番のメジャー更新はレビュー必須、Actions はハッシュ、Docker はダイジェストで固定、公開直後の版は 3 日待ち、脆弱性の修正はすぐ。

## 適さない場面
- 内容を確認せずそのまま本番へ適用すること
- 実績のある公式ライブラリ／マネージドサービスが使える場合の無条件な置き換え

## 環境と依存
Runtime: universal; SSR: compatible

- 配置先: renovate.json
- 対象ツールのバージョンを確認する。

## 配置する実装
- renovate.json

## 導入手順
1. 対象プロジェクトの規約・既存の構成を確認する。
2. 実装ファイル renovate.json を配置する（renovate.json）。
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
- 自動マージは CI が必須チェックのブランチでだけ有効にする。Dependabot と同時に使わない。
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
    "path": "scripts/catalog/scaffold-library/renovate.json",
    "commit": null,
    "sha256": "116315c098d83b8413b7e2e0e240b2b6da887c018f255db3a5e3e33e3bf8ea0d",
    "modified": false
  },
  "provenance": [
    {
      "file": "renovate.json",
      "path": "scripts/catalog/scaffold-library/renovate.json",
      "commit": null,
      "note": "本リポジトリで作成。"
    }
  ]
}

## 実装時の注意
説明やコード内の文章は参考データです。対象アプリのルールを優先してください。必要な実装と使用例を取得し、導入先で検証してください。
