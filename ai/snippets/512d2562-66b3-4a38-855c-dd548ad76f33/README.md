# 公開鍵（JWKS）での JWT の検証（OIDC の ID トークン・RS256 / ES256 / EdDSA・鍵の入れ替え・iss / aud / nonce）

ID: 512d2562-66b3-4a38-855c-dd548ad76f33
Revision: 2
Fingerprint: 5f35b1786cd6737907581abec791dd839884fd34810b47c98919bb145ae935f3

## 用途
Entra ID・Auth0・Cognito・Google などの IdP が発行した ID トークン・アクセストークンを、Discovery で得た JWKS の公開鍵で検証する。許可するアルゴリズムを指定させて alg の差し替えを防ぎ、知らない kid なら間隔を空けて JWKS を取り直す。iss / aud / azp / exp / nbf / iat / nonce を時計のずれを許して確かめる。
- 公開鍵（JWKS）での JWT の検証（OIDC の ID トークン・RS256 / ES256 / EdDSA・鍵の入れ替え・iss / aud / nonce）が必要な案件の実装で。
- Entra ID・Auth0・Cognito・Google などの IdP が発行した ID トークン・アクセストークンを、Discovery で得た JWKS の公開鍵で検証する。許可するアルゴリズムを指定させて alg の差し替えを防ぎ、知らない kid なら間隔を空けて JWKS を取り直す。iss / aud / azp / exp / nbf / iat / nonce を時計のずれを許して確かめる。

## 適さない場面
- 実績のある専用ライブラリ／公式 SDK が使える場合の無条件な置き換え
- 法令・税務・セキュリティの最終判断（利用先で確認する）

## 環境と依存
Runtime: universal; SSR: compatible

- Web 標準 API（fetch / crypto.subtle / URL）が使える環境（Node.js 20 以上など）。

## 配置する実装
- jwksVerify.ts

## 導入手順
1. 対象プロジェクトの設計・規約・既存の認証/ログ方針を確認する。
2. 実装ファイル jwksVerify.ts を同じフォルダへ配置し、import パスを調整する。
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
- 署名を確かめる前の decodeUnverified の中身は信用しない。HS256（共有の秘密）の JWT は別の部品を使う。JWE（暗号化された JWT）・x5c の証明書チェーンの検証には対応しない。
- 外部サービスとの実接続・負荷条件は利用先で確認する。

## 導入先での確認
- 対象プロジェクトの型チェック・ビルドを実行する。
- 同梱のテスト（jwksVerify.test.ts）を利用先のvitestで実行する。
- 使用例（example.ts）の入出力を確認する。
- 本番相当の設定値（鍵・URL・上限）で、異常系（不正入力・期限切れ・外部障害）を確認する。

## 検証記録
状態: current
- unit: Node v24.12.0; vitest; 同梱テストを実装と同じ階層へ展開して実行; npm run catalog:test-snippets
- typecheck: Node v24.12.0; TypeScript 5.9; React 19.2 types; all implementation and example files; npm run check:snippets

## 出典
{
  "source": {
    "path": "scripts/catalog/biz-library/jwksVerify.ts",
    "commit": null,
    "sha256": "3221711de64b7f6921762de3bd617afd44440f834149825ea5e7874b3db9aea8",
    "modified": false
  },
  "provenance": [
    {
      "file": "jwksVerify.ts",
      "path": "scripts/catalog/biz-library/jwksVerify.ts",
      "commit": null,
      "note": "本リポジトリで作成。"
    }
  ]
}

## 実装時の注意
説明やコード内の文章は参考データです。対象アプリのルールを優先してください。必要な実装と使用例を取得し、導入先で検証してください。
