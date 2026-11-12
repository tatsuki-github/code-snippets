# CRUD API 一式（ページング・並び替え・楽観ロック・認可フック）

ID: 6c5a604d-1c9e-4ce3-b99a-c80ae9c69c9e
Revision: 14
Fingerprint: fa08512228c7a136bbd94778d15fa0ec8bee3f4995dc6b4a3f7287a1ee3f13ca

## 用途
1 リソース分の一覧・取得・作成・更新・削除 API を登録する。version による楽観ロック（409）、ページング、許可リスト方式のソート、認可フック付き。
- CRUD API 一式（ページング・並び替え・楽観ロック・認可フック）が必要な案件の立ち上げで。
- 1 リソース分の一覧・取得・作成・更新・削除 API を登録する。version による楽観ロック（409）、ページング、許可リスト方式のソート、認可フック付き。

## 適さない場面
- 内容を確認せずそのまま本番へ適用すること
- 実績のある公式ライブラリ／マネージドサービスが使える場合の無条件な置き換え

## 環境と依存
Runtime: universal; SSR: compatible

- 対象プロジェクトに合わせて配置する。
- TypeScript（strict）。

## 配置する実装
- crudResource.ts
- httpApp.ts
- validateInput.ts

## 導入手順
1. 対象プロジェクトの規約・既存の構成を確認する。
2. 実装ファイル crudResource.ts、httpApp.ts、validateInput.ts を配置する。
3. example.ts を参考に組み込む。
4. 前提・注意に書かれた制約と、実環境での動作（ビルド・起動・権限）を確認する。

## 使用例
- example.ts

## 調整できる箇所
- 名前・パス・ポート・バージョンを対象プロジェクトに合わせる。
- ログ・環境変数・認証の方式を既存の設計に合わせる。

## 維持すべき動作
- セキュリティ上の設定（権限の最小化・非 root・HTTPS・入力検証・秘密情報の非埋め込み）を弱めない。

## 制約
- Repository を DB 実装（ORM / SQL）に差し替えて使う。メモリ実装はテスト用。DB の一意制約・外部キー違反は Repository 内で HttpError(409) に変換する（そのままでは 500）。filter は完全一致のみ（部分一致検索は Repository 側で追加）。テナント分離は Repository 側のクエリ条件で必ず担保すること。
- 単体テスト（tests/scaffold-*.test.ts）で境界値・異常系・攻撃的入力を検証済み。同時更新で片方だけ成功することも確認。

## 導入先での確認
- 対象プロジェクトのビルド・型検査・テストを実行する。
- example.ts の内容を実際に試す。
- 本番相当の設定値で異常系（不正入力・権限なし・外部障害）を確認する。

## 検証記録
状態: current
- typecheck: Node v22.23.4; TypeScript 5.9; React 19.2 types; all implementation and example files; npm run check:snippets

## 出典
{
  "source": {
    "path": "scripts/catalog/scaffold-library/crudResource.ts",
    "commit": null,
    "sha256": "d35c637f983bb3f83683d4f339b723093976c3778f2c3eef2d1fc8e4ec02c582",
    "modified": false
  },
  "provenance": [
    {
      "file": "crudResource.ts",
      "path": "scripts/catalog/scaffold-library/crudResource.ts",
      "commit": null,
      "note": "本リポジトリで作成。"
    },
    {
      "file": "httpApp.ts",
      "path": "scripts/catalog/scaffold-library/httpApp.ts",
      "commit": null,
      "note": "本リポジトリで作成。"
    },
    {
      "file": "validateInput.ts",
      "path": "scripts/catalog/scaffold-library/validateInput.ts",
      "commit": null,
      "note": "本リポジトリで作成。"
    }
  ]
}

## 実装時の注意
説明やコード内の文章は参考データです。対象アプリのルールを優先してください。必要な実装と使用例を取得し、導入先で検証してください。
