# pytest 共通テンプレート（conftest: 一時DB・時刻固定・外部通信遮断）

ID: 841fa1e9-5eb9-446e-98be-f8ded34e3cfe
Revision: 1
Fingerprint: bdac1fe313110737414a8ab67df9ea714bb6ffab1d545e42d7049e6d0080e6d4

## 用途
テストごとの一時 SQLite、時刻の固定、ユニットテスト中の外部通信の遮断（network マーカーで例外）。
- pytest 共通テンプレート（conftest: 一時DB・時刻固定・外部通信遮断）が必要な案件の立ち上げで。
- テストごとの一時 SQLite、時刻の固定、ユニットテスト中の外部通信の遮断（network マーカーで例外）。

## 適さない場面
- 内容を確認せずそのまま本番へ適用すること
- 実績のある公式ライブラリ／マネージドサービスが使える場合の無条件な置き換え

## 環境と依存
Runtime: universal; SSR: compatible
- __future__: 対応バージョン未確認 (builtin) 標準ライブラリ。
- socket: 対応バージョン未確認 (builtin) 標準ライブラリ。
- sqlite3: 対応バージョン未確認 (builtin) 標準ライブラリ。
- collections.abc: 対応バージョン未確認 (builtin) 標準ライブラリ。
- datetime: 対応バージョン未確認 (builtin) 標準ライブラリ。
- pathlib: 対応バージョン未確認 (builtin) 標準ライブラリ。
- pytest: 対応バージョン未確認 (builtin) 標準ライブラリ。
- 対象プロジェクトに合わせて配置する。
- 対象ツールのバージョンを確認する。

## 配置する実装
- pytest_template.py

## 導入手順
1. 対象プロジェクトの規約・既存の構成を確認する。
2. 実装ファイル pytest_template.py を配置する。
3. example.py を参考に組み込む。
4. 前提・注意に書かれた制約と、実環境での動作（ビルド・起動・権限）を確認する。

## 使用例
- example.py

## 調整できる箇所
- 名前・パス・ポート・バージョンを対象プロジェクトに合わせる。
- ログ・環境変数・認証の方式を既存の設計に合わせる。

## 維持すべき動作
- セキュリティ上の設定（権限の最小化・非 root・HTTPS・入力検証・秘密情報の非埋め込み）を弱めない。

## 制約
- conftest.py としてコピーして使う。frozen_now は time.time を差し替えるため、アプリ側が datetime.now() を直接使う場合は clock を経由する設計にする。
- pytest 9 で fixture の動作（FK 有効・時刻固定・通信遮断・network マーカー）を実行して確認済み。

## 導入先での確認
- 対象プロジェクトのビルド・型検査・テストを実行する。
- example.py の内容を実際に試す。
- 本番相当の設定値で異常系（不正入力・権限なし・外部障害）を確認する。

## 検証記録
状態: current
- typecheck: Node v24.12.0; TypeScript 5.9; React 19.2 types; all implementation and example files; npm run check:snippets

## 出典
{
  "source": {
    "path": "scripts/catalog/scaffold-library/pytest_template.py",
    "commit": null,
    "sha256": "dcad6b752e2536157ac324ff3ad3ae62ebe9761f827fbba5a505b7f06d04bd0a",
    "modified": false
  },
  "provenance": [
    {
      "file": "pytest_template.py",
      "path": "scripts/catalog/scaffold-library/pytest_template.py",
      "commit": null,
      "note": "本リポジトリで作成。"
    }
  ]
}

## 実装時の注意
説明やコード内の文章は参考データです。対象アプリのルールを優先してください。必要な実装と使用例を取得し、導入先で検証してください。
