# 提案書テンプレート（課題・目標・範囲と対象外・進め方・費用・リスク）

ID: 33333c9b-6377-4be1-b364-21485229efb6
Revision: 2
Fingerprint: 4c06371302faa0a694ffc04d2dbf02a01b30eab3fdf71b671db43a15ef778af5

## 用途
現状と課題、成功の基準、提案の範囲と対象外、方式と理由、日程、体制、費用、リスク、前提と次の一歩までをまとめる提案書のひな形。
- 提案書テンプレート（課題・目標・範囲と対象外・進め方・費用・リスク）が必要な案件の立ち上げで。
- 現状と課題、成功の基準、提案の範囲と対象外、方式と理由、日程、体制、費用、リスク、前提と次の一歩までをまとめる提案書のひな形。

## 適さない場面
- 内容を確認せずそのまま本番へ適用すること
- 実績のある公式ライブラリ／マネージドサービスが使える場合の無条件な置き換え

## 環境と依存
Runtime: universal; SSR: compatible

- 対象プロジェクトに合わせて配置する。
- 対象ツールのバージョンを確認する。

## 配置する実装
- proposal-template.md

## 導入手順
1. 対象プロジェクトの規約・既存の構成を確認する。
2. 実装ファイル proposal-template.md を配置する。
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
- 〔 〕を案件の内容に置き換える。費用は見積書と一致させる。権利の帰属・秘密保持は契約書で定める（法務の助言ではない）。
- 節の構成・表の列数・置き換え箇所の形式を静的テストで確認済み。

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
    "path": "scripts/catalog/scaffold-library/proposal-template.md",
    "commit": null,
    "sha256": "3a2d423428a7ffcd988f7faec805fd8a76d1396a1f3ba7011c16ffd4d1f4debf",
    "modified": false
  },
  "provenance": [
    {
      "file": "proposal-template.md",
      "path": "scripts/catalog/scaffold-library/proposal-template.md",
      "commit": null,
      "note": "本リポジトリで作成。"
    }
  ]
}

## 実装時の注意
説明やコード内の文章は参考データです。対象アプリのルールを優先してください。必要な実装と使用例を取得し、導入先で検証してください。
