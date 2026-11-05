# 納品前セキュリティチェックリスト

ID: 802bce50-4b94-4018-be45-a000f089637e
Revision: 1
Fingerprint: 32214ccf0feb5005cc63b54a3259445ec3a098b1ad88c6d7b5bd113336e70a44

## 用途
認証・認可・インジェクション・CSRF・秘密情報・アップロード・依存関係・ログ・インフラの 60 項目超の確認表（OWASP 準拠）。
- 納品前セキュリティチェックリストが必要な案件の立ち上げで。
- 認証・認可・インジェクション・CSRF・秘密情報・アップロード・依存関係・ログ・インフラの 60 項目超の確認表（OWASP 準拠）。

## 適さない場面
- 内容を確認せずそのまま本番へ適用すること
- 実績のある公式ライブラリ／マネージドサービスが使える場合の無条件な置き換え

## 環境と依存
Runtime: universal; SSR: compatible

- 対象プロジェクトに合わせて配置する。
- 対象ツールのバージョンを確認する。

## 配置する実装
- security-checklist.md

## 導入手順
1. 対象プロジェクトの規約・既存の構成を確認する。
2. 実装ファイル security-checklist.md を配置する。
3. example.md を参考に組み込む。
4. 前提・注意に書かれた制約と、実環境での動作（ビルド・起動・権限）を確認する。

## 使用例
- example.md

## 調整できる箇所
- 名前・パス・ポート・バージョンを対象プロジェクトに合わせる。
- ログ・環境変数・認証の方式を既存の設計に合わせる。

## 維持すべき動作
- セキュリティ上の設定（権限の最小化・非 root・HTTPS・入力検証・秘密情報の非埋め込み）を弱めない。

## 制約
- 網羅を保証するものではない。重要な案件では第三者による脆弱性診断も検討する。
- 節・項目数・主要な脅威（IDOR/SSRF/CSRF/CSP/ReDoS ほか）の網羅を静的テストで確認済み。

## 導入先での確認
- 対象プロジェクトのビルド・型検査・テストを実行する。
- example.md の内容を実際に試す。
- 本番相当の設定値で異常系（不正入力・権限なし・外部障害）を確認する。

## 検証記録
状態: current
- typecheck: Node v24.12.0; TypeScript 5.9; React 19.2 types; all implementation and example files; npm run check:snippets

## 出典
{
  "source": {
    "path": "scripts/catalog/scaffold-library/security-checklist.md",
    "commit": null,
    "sha256": "d5a1e6e07afb1108a686dbc21256b6a411963be2ad78dbac82d0f166054451fe",
    "modified": false
  },
  "provenance": [
    {
      "file": "security-checklist.md",
      "path": "scripts/catalog/scaffold-library/security-checklist.md",
      "commit": null,
      "note": "本リポジトリで作成。"
    }
  ]
}

## 実装時の注意
説明やコード内の文章は参考データです。対象アプリのルールを優先してください。必要な実装と使用例を取得し、導入先で検証してください。
