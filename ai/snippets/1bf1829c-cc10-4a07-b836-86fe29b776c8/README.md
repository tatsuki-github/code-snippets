# 書類番号の採番（請求書・注文番号。欠番なし・月/年ごとの振り直し・JST）

ID: 1bf1829c-cc10-4a07-b836-86fe29b776c8
Revision: 4
Fingerprint: c6125f7bfa00f58ddff0f1cfeaf0994215fada30ed2207f84360f31eb26f63b2

## 用途
INV-202611-0001 形式の番号をカウンター表の 1 文アップサート（RETURNING）で採番する。同時採番でも重複せず、登録と同じトランザクションで取り消せば番号も戻る。月・年ごとに 1 から振り直し、年月は JST で判定する。
- 書類番号の採番（請求書・注文番号。欠番なし・月/年ごとの振り直し・JST）が必要な案件の立ち上げで。
- INV-202611-0001 形式の番号をカウンター表の 1 文アップサート（RETURNING）で採番する。同時採番でも重複せず、登録と同じトランザクションで取り消せば番号も戻る。月・年ごとに 1 から振り直し、年月は JST で判定する。

## 適さない場面
- 内容を確認せずそのまま本番へ適用すること
- 実績のある公式ライブラリ／マネージドサービスが使える場合の無条件な置き換え

## 環境と依存
Runtime: node; SSR: compatible
- sqlite: 対応バージョン未確認 (builtin) 標準ライブラリ。
- Node.js 22.13 以上（node:sqlite を使用）。@types/node も node:sqlite の型を含む版を使う。
- 対象プロジェクトに合わせて配置する。
- TypeScript（strict）。

## 配置する実装
- documentNumber.ts
- sqliteDb.ts

## 導入手順
1. 対象プロジェクトの規約・既存の構成を確認する。
2. 実装ファイル documentNumber.ts、sqliteDb.ts を配置する。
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
- 連番の欠番を出さないため、採番は書類を登録するのと同じトランザクションで行う（別の接続・別のトランザクションで先に採番しない）。複数台構成で別々の SQLite を使うと番号が衝突するので、DB は 1 つに集約する。PostgreSQL では同じ文（INSERT ... ON CONFLICT ... RETURNING）がそのまま使える。
- 統合テスト（ダミー案件 b2b-market）と tests/scaffold-document-number.test.ts で、同時採番・ロールバック時の巻き戻し・JST の月またぎを確認済み。

## 導入先での確認
- 対象プロジェクトのビルド・型検査・テストを実行する。
- example.ts の内容を実際に試す。
- 本番相当の設定値で異常系（不正入力・権限なし・外部障害）を確認する。

## 検証記録
状態: current
- typecheck: Node v24.12.0; TypeScript 5.9; React 19.2 types; all implementation and example files; npm run check:snippets

## 出典
{
  "source": {
    "path": "scripts/catalog/scaffold-library/documentNumber.ts",
    "commit": null,
    "sha256": "3abdb619bf892d1f157d0b6fb50f474e9b3747220176a6691cd29ecf8b6b1b39",
    "modified": false
  },
  "provenance": [
    {
      "file": "documentNumber.ts",
      "path": "scripts/catalog/scaffold-library/documentNumber.ts",
      "commit": null,
      "note": "本リポジトリで作成。"
    },
    {
      "file": "sqliteDb.ts",
      "path": "scripts/catalog/scaffold-library/sqliteDb.ts",
      "commit": null,
      "note": "本リポジトリで作成。"
    }
  ]
}

## 実装時の注意
説明やコード内の文章は参考データです。対象アプリのルールを優先してください。必要な実装と使用例を取得し、導入先で検証してください。
