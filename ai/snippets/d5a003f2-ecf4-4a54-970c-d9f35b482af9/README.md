# 利用規約テンプレート（Web サービス向けの骨子：適用・アカウント・料金・禁止事項・権利・免責・変更・管轄）

ID: d5a003f2-ecf4-4a54-970c-d9f35b482af9
Revision: 1
Fingerprint: 1d5e00b5b4710c75c3eb9e355f542592b2ca493ec65bd0680f07350d428a2cbc

## 用途
定義、アカウント管理、料金と解約、禁止事項、コンテンツの権利、サービスの変更と終了、利用停止、免責と責任の制限、規約の変更（定型約款）、準拠法と管轄。
- 利用規約テンプレート（Web サービス向けの骨子：適用・アカウント・料金・禁止事項・権利・免責・変更・管轄）が必要な案件の立ち上げで。
- 定義、アカウント管理、料金と解約、禁止事項、コンテンツの権利、サービスの変更と終了、利用停止、免責と責任の制限、規約の変更（定型約款）、準拠法と管轄。

## 適さない場面
- 内容を確認せずそのまま本番へ適用すること
- 実績のある公式ライブラリ／マネージドサービスが使える場合の無条件な置き換え

## 環境と依存
Runtime: universal; SSR: compatible

- 対象プロジェクトに合わせて配置する。
- 対象ツールのバージョンを確認する。

## 配置する実装
- terms-of-service-template.md

## 導入手順
1. 対象プロジェクトの規約・既存の構成を確認する。
2. 実装ファイル terms-of-service-template.md を配置する。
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
- 骨子であり法的助言ではない。サービスの実態に合わせて書き換え、公開前に弁護士など専門家の確認を受ける。
- 必須の条項と、空欄（○）を埋める旨の注意が入っていることをテストで確認済み。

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
    "path": "scripts/catalog/scaffold-library/terms-of-service-template.md",
    "commit": null,
    "sha256": "ee478f4fa17e13a963073fed9116bf8421da06b4b9c93e31157167d9611b06ba",
    "modified": false
  },
  "provenance": [
    {
      "file": "terms-of-service-template.md",
      "path": "scripts/catalog/scaffold-library/terms-of-service-template.md",
      "commit": null,
      "note": "本リポジトリで作成。"
    }
  ]
}

## 実装時の注意
説明やコード内の文章は参考データです。対象アプリのルールを優先してください。必要な実装と使用例を取得し、導入先で検証してください。
