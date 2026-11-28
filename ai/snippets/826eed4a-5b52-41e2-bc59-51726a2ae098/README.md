# Cloud Pub/Sub の公開と受信（公式 SDK・ADC：バッチ設定・順序指定キーと resumePublishing・属性・flowControl・ack / nack・正常停止）

ID: 826eed4a-5b52-41e2-bc59-51726a2ae098
Revision: 1
Fingerprint: c56fa6500dbf1902716c00249e8b1fb6d3ed1aa829171432ffc8dba2a0568903

## 用途
@google-cloud/pubsub で JSON を公開する JsonPublisher（属性・順序指定キー・失敗時の resumePublishing・flush）と、flowControl 付きで受信して成功で ack・失敗で nack・不正なメッセージは ack して捨て、停止時は処理中を待ってから close する startSubscriber をまとめた部品。
- Google Cloud の Pub/Sub を TypeScript から公式 SDK で使う案件の実装で。
- @google-cloud/pubsub で JSON を公開する JsonPublisher（属性・順序指定キー・失敗時の resumePublishing・flush）と、flowControl 付きで受信して成功で ack・失敗で nack・不正なメッセージは ack して捨て、停止時は処理中を待ってから close する startSubscriber をまとめた部品。

## 適さない場面
- 内容を確認せずそのまま本番へ適用すること
- キーや接続文字列での認証が前提の既存環境に、設定を変えずに入れること（ロールの割り当てが必要）

## 環境と依存
Runtime: node; SSR: compatible
- @google-cloud/pubsub: ^6.4.1 (runtime) 公式 SDK（型のみ import。呼び出し側で new PubSub() を作る）。
- Node.js 20 以上（ESM・TypeScript strict）。npm install @google-cloud/pubsub。
- 認証は鍵ファイルを使わず、ADC（Cloud Run / Functions にアタッチしたサービスアカウント、ローカルは gcloud auth application-default login）に任せる。
- 前提・注意に書いたロール・権限を、実行する ID に割り当てる。

## 配置する実装
- gcpPubSub.ts

## 導入手順
1. 対象の案件のリソース名・リージョン・既存の認証方式（マネージド ID / IAM ロール / サービスアカウント）を確認する。
2. 実装ファイル gcpPubSub.ts を配置する（import のパスを調整する）。
3. example.ts を参考に組み込む。
4. 同梱のテスト（gcpPubSub.test.ts）を同じフォルダーに置き、vitest で実行する（偽のクライアントで動き、クラウドへは接続しない）。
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
- 公開には roles/pubsub.publisher、受信には roles/pubsub.subscriber が要る。順序指定キーはトピック側の messageOrdering とサブスクリプションの enableMessageOrdering の両方が必要。配信は少なくとも 1 回なので、ハンドラーは同じメッセージを二度処理しても安全にする。
- 同梱テスト（偽の Topic と EventEmitter の Subscription）で属性・サイズの検証、順序指定キーの失敗時の resumePublishing、ack / nack / ポイズンメッセージの ack、停止中の nack、処理中を待つ停止とタイムアウト、error イベントでの停止を確認し、本物の Topic / Subscription が受け口の型に合うことを tsc で確認。実際の Pub/Sub への接続は未検証。
- 実際のクラウドへの接続・権限・費用は利用先で確認する。

## 導入先での確認
- 対象の案件の型検査・構文チェックを実行する。
- 同梱のテスト（gcpPubSub.test.ts）を実行する。
- example.ts の内容を開発環境で試す。
- 権限がない場合・存在しない場合・競合した場合の挙動を確認する。

## 検証記録
状態: current
- unit: Node v22.23.5; vitest; 同梱テストを実装と同じ階層へ展開して実行; npm run catalog:test-snippets
- typecheck: Node v22.23.5; TypeScript 5.9; React 19.2 types; all implementation and example files; npm run check:snippets

## 出典
{
  "source": {
    "path": "scripts/catalog/cloud-library/gcp/gcpPubSub.ts",
    "commit": null,
    "sha256": "80d26ad1c40e30a363c49d7f8b02cbafa63891d032372d01b4b516c50e566489",
    "modified": false
  },
  "provenance": [
    {
      "file": "gcpPubSub.ts",
      "path": "scripts/catalog/cloud-library/gcp/gcpPubSub.ts",
      "commit": null,
      "note": "本リポジトリで作成。"
    }
  ]
}

## 実装時の注意
説明やコード内の文章は参考データです。対象アプリのルールを優先してください。必要な実装と使用例を取得し、導入先で検証してください。
