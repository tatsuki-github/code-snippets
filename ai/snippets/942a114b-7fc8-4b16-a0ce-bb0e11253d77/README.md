# Firestore の型付きリポジトリ（公式 SDK・ADC：withConverter・create の重複検知・lastUpdateTime の楽観ロック・startAfter のページング・トランザクション・500 件ずつのバッチ）

ID: 942a114b-7fc8-4b16-a0ce-bb0e11253d77
Revision: 1
Fingerprint: f2dad9b7b8c68ccdb9a33df3eac12d28156ae84c4fb888e5bab11acb84c16dc0

## 用途
@google-cloud/firestore で 1 コレクションを型付きに扱うリポジトリ。get（なければ undefined）・create（既存なら DocumentAlreadyExistsError）・lastUpdateTime 前提条件での更新・フィールド＋文書 ID のカーソルでのページング・runTransaction・WriteBatch（500 件ずつ）・BulkWriter での大量削除を提供する。
- Google Cloud の Firestore を TypeScript から公式 SDK で使う案件の実装で。
- @google-cloud/firestore で 1 コレクションを型付きに扱うリポジトリ。get（なければ undefined）・create（既存なら DocumentAlreadyExistsError）・lastUpdateTime 前提条件での更新・フィールド＋文書 ID のカーソルでのページング・runTransaction・WriteBatch（500 件ずつ）・BulkWriter での大量削除を提供する。

## 適さない場面
- 内容を確認せずそのまま本番へ適用すること
- キーや接続文字列での認証が前提の既存環境に、設定を変えずに入れること（ロールの割り当てが必要）

## 環境と依存
Runtime: node; SSR: compatible
- @google-cloud/firestore: ^9.4.1 (runtime) 公式 SDK（FieldPath と Timestamp を使う）。
- Node.js 20 以上（ESM・TypeScript strict）。npm install @google-cloud/firestore。
- 認証は鍵ファイルを使わず、ADC（Cloud Run / Functions にアタッチしたサービスアカウント、ローカルは gcloud auth application-default login）に任せる。
- 前提・注意に書いたロール・権限を、実行する ID に割り当てる。

## 配置する実装
- gcpFirestoreRepository.ts

## 導入手順
1. 対象の案件のリソース名・リージョン・既存の認証方式（マネージド ID / IAM ロール / サービスアカウント）を確認する。
2. 実装ファイル gcpFirestoreRepository.ts を配置する（import のパスを調整する）。
3. example.ts を参考に組み込む。
4. 同梱のテスト（gcpFirestoreRepository.test.ts）を同じフォルダーに置き、vitest で実行する（偽のクライアントで動き、クラウドへは接続しない）。
5. 開発環境のクラウドで、ロールの割り当てと実際の読み書きを確認する。

## 使用例
- example.ts

## 調整できる箇所
- リソース名・エンドポイント・リージョンを環境変数や設定から渡す。
- ログ出力・エラーの型を既存の設計に合わせる。

## 維持すべき動作
- 秘密情報（キー・接続文字列・パスワード）をコードに書かず、キーなしの認証を使う。
- 条件付き書き込み（ETag・バージョン・上書き禁止）や、存在しないときの扱い（404 を値なしにする）を弱めない。
- SDK の既定の再試行と、ここで足した再試行を二重にしない。

## 制約
- 実行サービスアカウントに roles/datastore.user が要る。where と orderBy を組み合わせるクエリには複合インデックスが必要。バッチは原子的だがバッチ間は原子的ではなく、1 リクエストは 10 MiB 以下に収める。トランザクションの関数は競合時に再実行されるので副作用を持たせない。
- 同梱テスト（メモリ上の偽の Firestore）で ALREADY_EXISTS・FAILED_PRECONDITION・NOT_FOUND の変換、文書 ID 順とフィールド順（昇順・降順）のページング、トランザクションの再実行、500 件ずつのバッチ、BulkWriter の再試行と失敗の集計を確認。実際の Firestore への接続は未検証。
- 実際のクラウドへの接続・権限・費用は利用先で確認する。

## 導入先での確認
- 対象の案件の型検査・構文チェックを実行する。
- 同梱のテスト（gcpFirestoreRepository.test.ts）を実行する。
- example.ts の内容を開発環境で試す。
- 権限がない場合・存在しない場合・競合した場合の挙動を確認する。

## 検証記録
状態: current
- unit: Node v22.23.5; vitest; 同梱テストを実装と同じ階層へ展開して実行; npm run catalog:test-snippets
- typecheck: Node v22.23.5; TypeScript 5.9; React 19.2 types; all implementation and example files; npm run check:snippets

## 出典
{
  "source": {
    "path": "scripts/catalog/cloud-library/gcp/gcpFirestoreRepository.ts",
    "commit": null,
    "sha256": "d2c840fc92b699bd8c6009a1965d9887464860dfa2bcfb6f834581806132caa5",
    "modified": false
  },
  "provenance": [
    {
      "file": "gcpFirestoreRepository.ts",
      "path": "scripts/catalog/cloud-library/gcp/gcpFirestoreRepository.ts",
      "commit": null,
      "note": "本リポジトリで作成。"
    }
  ]
}

## 実装時の注意
説明やコード内の文章は参考データです。対象アプリのルールを優先してください。必要な実装と使用例を取得し、導入先で検証してください。
