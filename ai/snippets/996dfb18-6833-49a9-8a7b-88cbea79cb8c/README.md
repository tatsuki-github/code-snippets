# 静的ファイル配信（SPA フォールバック・トラバーサル対策）

ID: 996dfb18-6833-49a9-8a7b-88cbea79cb8c
Revision: 3
Fingerprint: 2a2ad9ac810f9edeaba5b25f14ae296702ceba487332f80379821b3763c24130

## 用途
ビルド済みフロントを配信するミドルウェア。未知の画面パスは index.html へ、拡張子付きの未存在ファイルは 404、ハッシュ付き assets は長期キャッシュ。
- 静的ファイル配信（SPA フォールバック・トラバーサル対策）が必要な案件の立ち上げで。
- ビルド済みフロントを配信するミドルウェア。未知の画面パスは index.html へ、拡張子付きの未存在ファイルは 404、ハッシュ付き assets は長期キャッシュ。

## 適さない場面
- 内容を確認せずそのまま本番へ適用すること
- 実績のある公式ライブラリ／マネージドサービスが使える場合の無条件な置き換え

## 環境と依存
Runtime: node; SSR: compatible
- fs: 対応バージョン未確認 (builtin) 標準ライブラリ。
- path: 対応バージョン未確認 (builtin) 標準ライブラリ。
- 対象プロジェクトに合わせて配置する。
- TypeScript（strict）。

## 配置する実装
- staticFiles.ts
- httpApp.ts

## 導入手順
1. 対象プロジェクトの規約・既存の構成を確認する。
2. 実装ファイル staticFiles.ts、httpApp.ts を配置する。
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
- Node.js のファイルシステム（node:fs）を使う。大容量ファイル・Range リクエスト・圧縮配信（gzip/br）は未対応（CDN / リバースプロキシで行う）。
- 単体テスト（tests/scaffold-*.test.ts）で境界値・異常系・攻撃的入力を検証済み。実コンテナ（ダミー案件）で SPA 表示を確認。

## 導入先での確認
- 対象プロジェクトのビルド・型検査・テストを実行する。
- example.ts の内容を実際に試す。
- 本番相当の設定値で異常系（不正入力・権限なし・外部障害）を確認する。

## 検証記録
状態: unverified
未確認

## 出典
{
  "source": {
    "path": "scripts/catalog/scaffold-library/staticFiles.ts",
    "commit": null,
    "sha256": "11701f78a384e2ec8c4b83d8e4481677c147e47aec985188fa154cb83a11b476",
    "modified": false
  },
  "provenance": [
    {
      "file": "staticFiles.ts",
      "path": "scripts/catalog/scaffold-library/staticFiles.ts",
      "commit": null,
      "note": "本リポジトリで作成。"
    },
    {
      "file": "httpApp.ts",
      "path": "scripts/catalog/scaffold-library/httpApp.ts",
      "commit": null,
      "note": "本リポジトリで作成。"
    }
  ]
}

## 実装時の注意
説明やコード内の文章は参考データです。対象アプリのルールを優先してください。必要な実装と使用例を取得し、導入先で検証してください。
