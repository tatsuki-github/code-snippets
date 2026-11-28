# Durable Functions のオーケストレーション（durable-functions v3：関数チェーンと補償・同時実行数の上限つきファンアウト・RetryOptions・サブオーケストレーション・HTTP スターター）

ID: 77f697c1-9110-4e69-8f72-18266c41ad97
Revision: 1
Fingerprint: 95a9c152d32a1b5341b82a0a8dacc96c95d7bbb5f8feee564982d74ce7eae4e0

## 用途
durable-functions v3 のオーケストレーター パターン集。関数チェーン（失敗時の補償処理）、上限ごとに Task.all で待つファンアウト／ファンイン（customStatus で進捗）、RetryOptions によるアクティビティの再試行、決定的な instanceId のサブオーケストレーション、実行中なら 409 を返す HTTP スターター（createCheckStatusResponse）を含み、決定性の注意（currentUtcDateTime・isReplaying）をコメントで示す。
- Azure の Azure Durable Functions を TypeScript から公式 SDK で使う案件の実装で。
- durable-functions v3 のオーケストレーター パターン集。関数チェーン（失敗時の補償処理）、上限ごとに Task.all で待つファンアウト／ファンイン（customStatus で進捗）、RetryOptions によるアクティビティの再試行、決定的な instanceId のサブオーケストレーション、実行中なら 409 を返す HTTP スターター（createCheckStatusResponse）を含み、決定性の注意（currentUtcDateTime・isReplaying）をコメントで示す。

## 適さない場面
- 内容を確認せずそのまま本番へ適用すること
- キーや接続文字列での認証が前提の既存環境に、設定を変えずに入れること（ロールの割り当てが必要）

## 環境と依存
Runtime: node; SSR: compatible
- durable-functions: ^3.6.0 (runtime) Durable Functions の Node.js SDK（v4 プログラミングモデル用）。
- @azure/functions: ^4.17.1 (runtime) HttpRequest・InvocationContext の型。
- Node.js 20 以上（ESM・TypeScript strict）。npm install durable-functions @azure/functions。
- 認証はキーや接続文字列を使わず、Microsoft Entra ID（ローカルは DefaultAzureCredential、Azure 上はマネージド ID）で行う。
- 前提・注意に書いたロール・権限を、実行する ID に割り当てる。

## 配置する実装
- azureDurableOrchestrations.ts

## 導入手順
1. 対象の案件のリソース名・リージョン・既存の認証方式（マネージド ID / IAM ロール / サービスアカウント）を確認する。
2. 実装ファイル azureDurableOrchestrations.ts を配置する（import のパスを調整する）。
3. example.ts を参考に組み込む。
4. 同梱のテスト（azureDurableOrchestrations.test.ts）を同じフォルダーに置き、vitest で実行する（偽のクライアントで動き、クラウドへは接続しない）。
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
- オーケストレーターは履歴から再生されるので、new Date()・乱数・I/O を使わない（アクティビティで行う）。アクティビティは少なくとも 1 回実行されるので冪等に書く。実行中のインスタンスがあるときにオーケストレーターの呼び出し順を変えない。
- 同梱テストでオーケストレーターのジェネレーターを偽の context で最後まで動かし、呼び出し順・補償・上限ごとの Task.all（10・10・3）・customStatus・子の instanceId・HTTP スターターの 202／409／400／422 を確認。Durable Functions のホスト上での実行は未検証。
- 実際のクラウドへの接続・権限・費用は利用先で確認する。

## 導入先での確認
- 対象の案件の型検査・構文チェックを実行する。
- 同梱のテスト（azureDurableOrchestrations.test.ts）を実行する。
- example.ts の内容を開発環境で試す。
- 権限がない場合・存在しない場合・競合した場合の挙動を確認する。

## 検証記録
状態: current
- unit: Node v22.23.5; vitest; 同梱テストを実装と同じ階層へ展開して実行; npm run catalog:test-snippets
- typecheck: Node v22.23.5; TypeScript 5.9; React 19.2 types; all implementation and example files; npm run check:snippets

## 出典
{
  "source": {
    "path": "scripts/catalog/cloud-library/azure/azureDurableOrchestrations.ts",
    "commit": null,
    "sha256": "cb5b91902576f2cf3c16578100a5769273ec5de3f16aaf1d1d63e1372b59e4e1",
    "modified": false
  },
  "provenance": [
    {
      "file": "azureDurableOrchestrations.ts",
      "path": "scripts/catalog/cloud-library/azure/azureDurableOrchestrations.ts",
      "commit": null,
      "note": "本リポジトリで作成。"
    }
  ]
}

## 実装時の注意
説明やコード内の文章は参考データです。対象アプリのルールを優先してください。必要な実装と使用例を取得し、導入先で検証してください。
