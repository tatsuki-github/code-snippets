# 改ざん検知つき追記型ログ（ハッシュチェーン・外部アンカー）

ID: 7d7e590e-d6e5-4819-a505-bbe94e57c422
Revision: 4
Fingerprint: 3b8692666dfa1646e70c8b49845483f4898e472f51d8e63082d98bdb8102c475

## 用途
各行のハッシュに直前の行のハッシュを含め、書き換え・削除・差し込みを検証で検出する追記型ログ（SQLite）。更新・削除禁止と連番の飛び検査のトリガー SQL 付き。外部保管のアンカー（seq とハッシュ）で、末尾の切り詰めや全行の作り直しも検出する。
- 改ざん検知つき追記型ログ（ハッシュチェーン・外部アンカー）が必要な案件の実装で。
- 各行のハッシュに直前の行のハッシュを含め、書き換え・削除・差し込みを検証で検出する追記型ログ（SQLite）。更新・削除禁止と連番の飛び検査のトリガー SQL 付き。外部保管のアンカー（seq とハッシュ）で、末尾の切り詰めや全行の作り直しも検出する。

## 適さない場面
- 実績のある専用ライブラリ／公式 SDK が使える場合の無条件な置き換え
- 法令・税務・セキュリティの最終判断（利用先で確認する）

## 環境と依存
Runtime: node; SSR: compatible
- sqlite: 対応バージョン未確認 (builtin) 標準ライブラリ。
- crypto: 対応バージョン未確認 (builtin) 標準ライブラリ。
- Node.js 22.13 以上（node:sqlite を使用）。@types/node も node:sqlite の型を含む版を使う。

## 配置する実装
- hashChain.ts
- canonicalJson.ts

## 導入手順
1. 対象プロジェクトの設計・規約・既存の認証/ログ方針を確認する。
2. 実装ファイル hashChain.ts、canonicalJson.ts を同じフォルダへ配置し、import パスを調整する。
3. example.ts を参考に呼び出しを組み込む。
4. 前提・注意に書かれた制約（保存先・上限・外部サービス設定）を満たす。

## 使用例
- example.ts

## 調整できる箇所
- 配置先・import パス・エラー型を対象プロジェクトの規約に合わせる。
- ログ出力・環境変数の取得方法を対象環境に合わせる。

## 維持すべき動作
- セキュリティ上の検証（署名・有効期限・許可リスト・エスケープ）を弱めない。
- 入力が不正な場合は黙って成功させず、例外または明示的な失敗を返す。

## 制約
- DB 管理者がトリガーを外して全行を整合するよう作り直すと、DB の中だけでは見抜けない。アンカー（GET で取れる最新の seq とハッシュ）を DB の外（別システム・別アカウントの WORM ストレージ・紙）に定期保管し、verifyChain に渡して照合すること。appendEvent は BEGIN IMMEDIATE のトランザクションの中で呼ぶ（採番の競合防止）。時刻はアプリが渡す。payload に個人情報を入れない（追記専用なので後から消せない。必要なら ID や分類だけにする）。テナントごとに独立したチェーン。
- 外部サービスとの実接続・負荷条件は利用先で確認する。

## 導入先での確認
- 対象プロジェクトの型チェック・ビルドを実行する。
- 使用例（example.ts）の入出力を確認する。
- 本番相当の設定値（鍵・URL・上限）で、異常系（不正入力・期限切れ・外部障害）を確認する。

## 検証記録
状態: current
- typecheck: Node v24.12.0; TypeScript 5.9; React 19.2 types; all implementation and example files; npm run check:snippets

## 出典
{
  "source": {
    "path": "scripts/catalog/biz-library/hashChain.ts",
    "commit": null,
    "sha256": "6ae060670459cadcb736b622c37338958959236c76ddd22b320b21fca0c5231d",
    "modified": false
  },
  "provenance": [
    {
      "file": "hashChain.ts",
      "path": "scripts/catalog/biz-library/hashChain.ts",
      "commit": null,
      "note": "本リポジトリで作成。"
    },
    {
      "file": "canonicalJson.ts",
      "path": "scripts/catalog/biz-library/canonicalJson.ts",
      "commit": null,
      "note": "本リポジトリで作成。"
    }
  ]
}

## 実装時の注意
説明やコード内の文章は参考データです。対象アプリのルールを優先してください。必要な実装と使用例を取得し、導入先で検証してください。
