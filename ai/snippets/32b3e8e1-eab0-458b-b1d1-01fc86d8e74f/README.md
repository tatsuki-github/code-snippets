# React テスト用ヘルパー（Provider 包み + userEvent）

ID: 32b3e8e1-eab0-458b-b1d1-01fc86d8e74f
Revision: 1
Fingerprint: 5d22005c5fe463c2eef7ed8515859f26b3172dbf905adb932c87f99153f2ceec

## 用途
Testing Library で Provider をまとめて包み、userEvent を併せて返す render ヘルパー。
- React テスト用ヘルパー（Provider 包み + userEvent）が必要な案件の立ち上げで。
- Testing Library で Provider をまとめて包み、userEvent を併せて返す render ヘルパー。

## 適さない場面
- 内容を確認せずそのまま本番へ適用すること
- 実績のある公式ライブラリ／マネージドサービスが使える場合の無条件な置き換え

## 環境と依存
Runtime: universal; SSR: compatible
- react: 対応バージョン未確認 (peer) React 18 以上。
- @testing-library/react: 対応バージョン未確認 (runtime) devDependencies に追加する。
- @testing-library/user-event: 対応バージョン未確認 (runtime) devDependencies に追加する。
- 対象プロジェクトに合わせて配置する。
- TypeScript（strict）。

## 配置する実装
- renderWithProviders.tsx

## 導入手順
1. 対象プロジェクトの規約・既存の構成を確認する。
2. 実装ファイル renderWithProviders.tsx を配置する。
3. example.tsx を参考に組み込む。
4. 前提・注意に書かれた制約と、実環境での動作（ビルド・起動・権限）を確認する。

## 使用例
- example.tsx

## 調整できる箇所
- 名前・パス・ポート・バージョンを対象プロジェクトに合わせる。
- ログ・環境変数・認証の方式を既存の設計に合わせる。

## 維持すべき動作
- セキュリティ上の設定（権限の最小化・非 root・HTTPS・入力検証・秘密情報の非埋め込み）を弱めない。

## 制約
- jsdom 環境（// @vitest-environment jsdom）で使う。実ブラウザでの確認は E2E（Playwright）で行う。
- jsdom で Provider の入れ子順と userEvent 操作を確認済み。

## 導入先での確認
- 対象プロジェクトのビルド・型検査・テストを実行する。
- example.tsx の内容を実際に試す。
- 本番相当の設定値で異常系（不正入力・権限なし・外部障害）を確認する。

## 検証記録
状態: current
- typecheck: Node v22.23.4; TypeScript 5.9; React 19.2 types; all implementation and example files; npm run check:snippets

## 出典
{
  "source": {
    "path": "scripts/catalog/scaffold-library/renderWithProviders.tsx",
    "commit": null,
    "sha256": "c31f783659007e6e116372d03a688c8caca9db43408ce1f697f21bd8b961981d",
    "modified": false
  },
  "provenance": [
    {
      "file": "renderWithProviders.tsx",
      "path": "scripts/catalog/scaffold-library/renderWithProviders.tsx",
      "commit": null,
      "note": "本リポジトリで作成。"
    }
  ]
}

## 実装時の注意
説明やコード内の文章は参考データです。対象アプリのルールを優先してください。必要な実装と使用例を取得し、導入先で検証してください。
