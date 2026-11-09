# 入力検証（型推論つきスキーマ・422 エラー）

ID: bff18d88-6236-4caa-835d-9525a041b75e
Revision: 9
Fingerprint: aaaa7ed13a8fe1f767100590835a81b24e71deaf4f1b6b985f2dcc53a4b47a9e

## 用途
JSON ボディ／クエリを型付きで検証し、未定義キーを捨てる（マスアサインメント対策）。項目別のエラーを 422 で返す。種類によって形が違う項目（discriminated）と、実在する日付（date）・時差つきの日時（dateTime）にも対応。
- 入力検証（型推論つきスキーマ・422 エラー）が必要な案件の立ち上げで。
- JSON ボディ／クエリを型付きで検証し、未定義キーを捨てる（マスアサインメント対策）。項目別のエラーを 422 で返す。種類によって形が違う項目（discriminated）と、実在する日付（date）・時差つきの日時（dateTime）にも対応。

## 適さない場面
- 内容を確認せずそのまま本番へ適用すること
- 実績のある公式ライブラリ／マネージドサービスが使える場合の無条件な置き換え

## 環境と依存
Runtime: universal; SSR: compatible

- 対象プロジェクトに合わせて配置する。
- TypeScript（strict）。

## 配置する実装
- validateInput.ts
- httpApp.ts

## 導入手順
1. 対象プロジェクトの規約・既存の構成を確認する。
2. 実装ファイル validateInput.ts、httpApp.ts を配置する。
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
- Zod が使える案件では Zod を優先してよい（同じ考え方の最小実装）。ネストの深さ・配列の件数に上限を設けている。
- 単体テスト（tests/scaffold-*.test.ts）で境界値・異常系・攻撃的入力を検証済み。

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
    "path": "scripts/catalog/scaffold-library/validateInput.ts",
    "commit": null,
    "sha256": "1e6dfc78906b6c52a1c6db1dedd558ae58038efdaccb27afddb590dc050cf1b8",
    "modified": false
  },
  "provenance": [
    {
      "file": "validateInput.ts",
      "path": "scripts/catalog/scaffold-library/validateInput.ts",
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
