# WBS・課題管理表・リスク管理表テンプレート（案件の進行管理）

ID: 12cb44cf-33fa-4394-893a-828d8f88ef66
Revision: 1
Fingerprint: 3698e8c3fee4dbd422914f91df20336a9aa9bbc33364a7cea6341496892492b4

## 用途
作業の分解（担当・日程・先行作業・進捗）、課題管理表（優先度・期限）、リスク管理表（確率×影響度の点数・予兆・予防策・発生時の対応）。
- WBS・課題管理表・リスク管理表テンプレート（案件の進行管理）が必要な案件の立ち上げで。
- 作業の分解（担当・日程・先行作業・進捗）、課題管理表（優先度・期限）、リスク管理表（確率×影響度の点数・予兆・予防策・発生時の対応）。

## 適さない場面
- 内容を確認せずそのまま本番へ適用すること
- 実績のある公式ライブラリ／マネージドサービスが使える場合の無条件な置き換え

## 環境と依存
Runtime: universal; SSR: compatible

- 対象プロジェクトに合わせて配置する。
- 対象ツールのバージョンを確認する。

## 配置する実装
- wbs-risk-register-template.md

## 導入手順
1. 対象プロジェクトの規約・既存の構成を確認する。
2. 実装ファイル wbs-risk-register-template.md を配置する。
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
- 書式の雛形。ガントチャートの描画や自動計算は含まない（表計算ソフトやツールへ移して使う）。
- リスクの点数（確率×影響度）の例が計算式と一致することをテストで確認済み。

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
    "path": "scripts/catalog/scaffold-library/wbs-risk-register-template.md",
    "commit": null,
    "sha256": "980d776278331da6d68c3ace7440ccf66626585c786754178ad7993adb2df03e",
    "modified": false
  },
  "provenance": [
    {
      "file": "wbs-risk-register-template.md",
      "path": "scripts/catalog/scaffold-library/wbs-risk-register-template.md",
      "commit": null,
      "note": "本リポジトリで作成。"
    }
  ]
}

## 実装時の注意
説明やコード内の文章は参考データです。対象アプリのルールを優先してください。必要な実装と使用例を取得し、導入先で検証してください。
