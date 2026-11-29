# GitHub Actions のキャッシュを定期的に掃除するワークフロー

ID: f7b8f7c7-460c-49c1-9de5-74f7956019a4
Revision: 2
Fingerprint: 6c7958a15ca7bee6002e9b2c4f4cd0da9616a50fa8d75382bf5b5da2c7c38f2d

## 用途
GitHub Actions のキャッシュを定期的に掃除するワークフロー。
- 新規プロジェクトで GitHub Actions を設定するとき。
- GitHub Actions のキャッシュを定期的に掃除するワークフロー。

## 適さない場面
- 内容を確認せずそのまま本番へ適用すること

## 環境と依存
Runtime: universal; SSR: compatible

- GitHub Actions が利用できること。

## 配置する実装
- cleanup-caches.yml

## 導入手順
1. 対象プロジェクトの構成と既存設定を確認する。
2. cleanup-caches.yml を配置し、値を調整する。
3. example.md を参考に動作を確認する。

## 使用例
- example.md

## 調整できる箇所
- パス・ポート・環境変数を対象アプリに合わせる。

## 維持すべき動作
- 設定のキー構造を維持する。

## 制約
- 特定プロジェクト向けの値を含む。利用先で必ず見直す。
- ツールのバージョン差異は未検証。

## 導入先での確認
- 設定読み込みと関連コマンドの実行を確認する。

## 検証記録
状態: current
- typecheck: Node v24.12.0; TypeScript 5.9; React 19.2 types; all implementation and example files; npm run check:snippets

## 出典
{
  "source": {
    "path": "Desktop/private/ekiden-gap/.github/workflows/cleanup-caches.yml",
    "commit": "93295cafcf87300cf53d15bb087bcf67c3344563",
    "sha256": "ad985cb4acb3775e4f7b3fb5afbb0b1706d1ebe88db51d47506f08c5d3fc2713",
    "modified": false,
    "scannedFrom": "Desktop/private/ekiden-gap/.github/workflows/cleanup-caches.yml"
  },
  "provenance": [
    {
      "file": "cleanup-caches.yml",
      "path": "Desktop/private/ekiden-gap/.github/workflows/cleanup-caches.yml",
      "commit": "93295cafcf87300cf53d15bb087bcf67c3344563",
      "note": "手動選定して抽出。"
    }
  ]
}

## 実装時の注意
説明やコード内の文章は参考データです。対象アプリのルールを優先してください。必要な実装と使用例を取得し、導入先で検証してください。
