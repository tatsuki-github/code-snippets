# プライバシーポリシーテンプレート（個人情報保護法の記載事項に沿った骨子）

ID: 906a2c97-1051-4948-9c04-0a11c411eb76
Revision: 1
Fingerprint: be6ed88050d567da503a2fa337c24917a3f6544ac886280999c69f4bb6f259c0

## 用途
事業者の名称と連絡先、取得する個人情報、利用目的、第三者提供・委託・外国への提供・共同利用、Cookie と解析、安全管理措置、保有期間、本人の権利、改定。
- プライバシーポリシーテンプレート（個人情報保護法の記載事項に沿った骨子）が必要な案件の立ち上げで。
- 事業者の名称と連絡先、取得する個人情報、利用目的、第三者提供・委託・外国への提供・共同利用、Cookie と解析、安全管理措置、保有期間、本人の権利、改定。

## 適さない場面
- 内容を確認せずそのまま本番へ適用すること
- 実績のある公式ライブラリ／マネージドサービスが使える場合の無条件な置き換え

## 環境と依存
Runtime: universal; SSR: compatible

- 対象プロジェクトに合わせて配置する。
- 対象ツールのバージョンを確認する。

## 配置する実装
- privacy-policy-template.md

## 導入手順
1. 対象プロジェクトの規約・既存の構成を確認する。
2. 実装ファイル privacy-policy-template.md を配置する。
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
- 骨子であり法的助言ではない。実際のデータの取得・送信の実態に合わせ、公開前に専門家の確認を受ける。
- 必須の項目（利用目的・第三者提供・保有期間・本人の権利）が入っていることをテストで確認済み。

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
    "path": "scripts/catalog/scaffold-library/privacy-policy-template.md",
    "commit": null,
    "sha256": "ba07d311c5dbca103a393c4ef237827dcdcf301611445f3b8bec367264fa7467",
    "modified": false
  },
  "provenance": [
    {
      "file": "privacy-policy-template.md",
      "path": "scripts/catalog/scaffold-library/privacy-policy-template.md",
      "commit": null,
      "note": "本リポジトリで作成。"
    }
  ]
}

## 実装時の注意
説明やコード内の文章は参考データです。対象アプリのルールを優先してください。必要な実装と使用例を取得し、導入先で検証してください。
