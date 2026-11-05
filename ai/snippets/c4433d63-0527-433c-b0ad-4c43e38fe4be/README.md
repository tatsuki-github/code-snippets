# 要件ヒアリングシート

ID: c4433d63-0527-433c-b0ad-4c43e38fe4be
Revision: 1
Fingerprint: 0ff11f1e2b5ae1f150bd22223711a9dce79eddabc3ba07bd34dc3fa003d16c21

## 用途
目的・利用者・機能/非機能・環境・体制・運用・リスクまで、初回打ち合わせで確認する 35 項目超のシート。
- 要件ヒアリングシートが必要な案件の立ち上げで。
- 目的・利用者・機能/非機能・環境・体制・運用・リスクまで、初回打ち合わせで確認する 35 項目超のシート。

## 適さない場面
- 内容を確認せずそのまま本番へ適用すること
- 実績のある公式ライブラリ／マネージドサービスが使える場合の無条件な置き換え

## 環境と依存
Runtime: universal; SSR: compatible

- 対象プロジェクトに合わせて配置する。
- 対象ツールのバージョンを確認する。

## 配置する実装
- requirements-hearing-sheet.md

## 導入手順
1. 対象プロジェクトの規約・既存の構成を確認する。
2. 実装ファイル requirements-hearing-sheet.md を配置する。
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
- 案件の規模に合わせて項目を取捨選択する。回答の空欄は見積もりの前提に反映する。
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
    "path": "scripts/catalog/scaffold-library/requirements-hearing-sheet.md",
    "commit": null,
    "sha256": "4f4d6ca5a3f2328ad34105deb6153914cfacac02420e5985bd8d3553660bda38",
    "modified": false
  },
  "provenance": [
    {
      "file": "requirements-hearing-sheet.md",
      "path": "scripts/catalog/scaffold-library/requirements-hearing-sheet.md",
      "commit": null,
      "note": "本リポジトリで作成。"
    }
  ]
}

## 実装時の注意
説明やコード内の文章は参考データです。対象アプリのルールを優先してください。必要な実装と使用例を取得し、導入先で検証してください。
