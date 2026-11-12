# 認証 API（登録・ログイン・本人情報・ロール確認）

ID: ca776dcf-e59f-4ffb-8730-121e7cabb3ab
Revision: 13
Fingerprint: c71684ab3f6fc4668eccb761969f69b13648f402d867f88736e3a8ce8aee5db2

## 用途
メール+パスワードの登録/ログイン、短命 JWT、ログイン試行のロック、ユーザー不在でも同じ応答・同程度の処理時間、ロール確認ミドルウェア。
- 認証 API（登録・ログイン・本人情報・ロール確認）が必要な案件の立ち上げで。
- メール+パスワードの登録/ログイン、短命 JWT、ログイン試行のロック、ユーザー不在でも同じ応答・同程度の処理時間、ロール確認ミドルウェア。

## 適さない場面
- 内容を確認せずそのまま本番へ適用すること
- 実績のある公式ライブラリ／マネージドサービスが使える場合の無条件な置き換え

## 環境と依存
Runtime: node; SSR: compatible
- crypto: 対応バージョン未確認 (builtin) 標準ライブラリ。
- 対象プロジェクトに合わせて配置する。
- TypeScript（strict）。

## 配置する実装
- authApi.ts
- httpApp.ts
- validateInput.ts
- jwt.ts
- passwordHash.ts

## 導入手順
1. 対象プロジェクトの規約・既存の構成を確認する。
2. 実装ファイル authApi.ts、httpApp.ts、validateInput.ts、jwt.ts、passwordHash.ts を配置する。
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
- パスワードハッシュに node:crypto（scrypt）を使うため Node.js 向け（Workers では jwt のみ流用し、ハッシュは別実装にする）。リフレッシュトークン・メール確認・パスワードリセットは含まない（biz-library の passwordReset を併用）。ロックはメモリ内のため複数台構成では共有ストアが必要。
- 単体テスト（tests/scaffold-*.test.ts）で境界値・異常系・攻撃的入力を検証済み。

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
    "path": "scripts/catalog/scaffold-library/authApi.ts",
    "commit": null,
    "sha256": "e490086b515039cbdf81a2435afd3232a2bedfe968b6428f6457a7d4974bbc22",
    "modified": false
  },
  "provenance": [
    {
      "file": "authApi.ts",
      "path": "scripts/catalog/scaffold-library/authApi.ts",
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
    },
    {
      "file": "jwt.ts",
      "path": "scripts/catalog/scaffold-library/jwt.ts",
      "commit": null,
      "note": "本リポジトリで作成。"
    },
    {
      "file": "passwordHash.ts",
      "path": "scripts/catalog/scaffold-library/passwordHash.ts",
      "commit": null,
      "note": "本リポジトリで作成。"
    }
  ]
}

## 実装時の注意
説明やコード内の文章は参考データです。対象アプリのルールを優先してください。必要な実装と使用例を取得し、導入先で検証してください。
