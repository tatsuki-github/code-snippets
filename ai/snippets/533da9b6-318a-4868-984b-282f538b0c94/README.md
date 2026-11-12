# 要件定義書テンプレート（機能要件・非機能要件・受入基準・未決事項）

ID: 533da9b6-318a-4868-984b-282f538b0c94
Revision: 1
Fingerprint: 6abfad88f9c5ef65c22ef879889672fcf12fe74cb3f59f25afb916b9fb9148d2

## 用途
背景と目的、利用者、業務の流れ、番号つきの機能要件と受入基準、画面・帳票、データ、外部連携、非機能要件、未決事項、合意の方法までをまとめる要件定義書のひな形。
- 要件定義書テンプレート（機能要件・非機能要件・受入基準・未決事項）が必要な案件の立ち上げで。
- 背景と目的、利用者、業務の流れ、番号つきの機能要件と受入基準、画面・帳票、データ、外部連携、非機能要件、未決事項、合意の方法までをまとめる要件定義書のひな形。

## 適さない場面
- 内容を確認せずそのまま本番へ適用すること
- 実績のある公式ライブラリ／マネージドサービスが使える場合の無条件な置き換え

## 環境と依存
Runtime: universal; SSR: compatible

- 対象プロジェクトに合わせて配置する。
- 対象ツールのバージョンを確認する。

## 配置する実装
- requirements-spec-template.md

## 導入手順
1. 対象プロジェクトの規約・既存の構成を確認する。
2. 実装ファイル requirements-spec-template.md を配置する。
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
- 〔 〕を置き換える。受入基準は合否が分かる文にし、非機能要件には数値を入れる。決まっていない事項は未決事項に移して期限を付ける。
- 節の構成・表の列数・要件 ID の形式を静的テストで確認済み。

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
    "path": "scripts/catalog/scaffold-library/requirements-spec-template.md",
    "commit": null,
    "sha256": "09dc3b936edb8763edcdd9f13016e0f8f05d52f1938577af38b479004998befc",
    "modified": false
  },
  "provenance": [
    {
      "file": "requirements-spec-template.md",
      "path": "scripts/catalog/scaffold-library/requirements-spec-template.md",
      "commit": null,
      "note": "本リポジトリで作成。"
    }
  ]
}

## 実装時の注意
説明やコード内の文章は参考データです。対象アプリのルールを優先してください。必要な実装と使用例を取得し、導入先で検証してください。
