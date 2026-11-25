# systemd のサービス定義（アプリの常駐・再起動・OS の保護機能）

ID: 8c4764e4-7a37-4fc0-9492-4874e1134208
Revision: 1
Fingerprint: d743cf56806039f0c27243eaaf5fafed0007e8174f95a4f5b2d9a6336e73a4bf

## 用途
専用ユーザーで動かし、書き込み先の制限・権限の昇格禁止・カーネル設定の変更禁止・システムコールの制限などの保護を有効にし、異常終了時の再起動とグレースフルな停止を設定する。
- systemd のサービス定義（アプリの常駐・再起動・OS の保護機能）が必要な案件の立ち上げで。
- 専用ユーザーで動かし、書き込み先の制限・権限の昇格禁止・カーネル設定の変更禁止・システムコールの制限などの保護を有効にし、異常終了時の再起動とグレースフルな停止を設定する。

## 適さない場面
- 内容を確認せずそのまま本番へ適用すること
- 実績のある公式ライブラリ／マネージドサービスが使える場合の無条件な置き換え

## 環境と依存
Runtime: universal; SSR: compatible

- 配置先: /etc/systemd/system/app.service
- 対象ツールのバージョンを確認する。

## 配置する実装
- app.service

## 導入手順
1. 対象プロジェクトの規約・既存の構成を確認する。
2. 実装ファイル app.service を配置する（/etc/systemd/system/app.service）。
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
- 書き込みは StateDirectory・LogsDirectory だけ。Node.js は MemoryDenyWriteExecute と両立しないので設定しない。systemd-analyze security で確認する。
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
    "path": "scripts/catalog/scaffold-library/app.service",
    "commit": null,
    "sha256": "bf6b9e283f19d03474506e5c4cbb7be00f9340371acf1b08825fadafd77c42a7",
    "modified": false
  },
  "provenance": [
    {
      "file": "app.service",
      "path": "scripts/catalog/scaffold-library/app.service",
      "commit": null,
      "note": "本リポジトリで作成。"
    }
  ]
}

## 実装時の注意
説明やコード内の文章は参考データです。対象アプリのルールを優先してください。必要な実装と使用例を取得し、導入先で検証してください。
