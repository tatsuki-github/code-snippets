# 特定商取引法に基づく表記テンプレート（通信販売の表示項目と、定期購入・返品の注意）

ID: 9b6264b0-ab16-4eab-8b46-68a65cdba676
Revision: 1
Fingerprint: 9eaea99c1a3a12de108bd9b629b1bcc71e3b78f80ec128603b9048c4fd005861

## 用途
販売事業者・責任者・所在地・連絡先・価格・必要料金・支払方法と時期・引渡時期・返品の条件・定期購入の条件の表示項目と、最終確認画面での表示の注意。
- 特定商取引法に基づく表記テンプレート（通信販売の表示項目と、定期購入・返品の注意）が必要な案件の立ち上げで。
- 販売事業者・責任者・所在地・連絡先・価格・必要料金・支払方法と時期・引渡時期・返品の条件・定期購入の条件の表示項目と、最終確認画面での表示の注意。

## 適さない場面
- 内容を確認せずそのまま本番へ適用すること
- 実績のある公式ライブラリ／マネージドサービスが使える場合の無条件な置き換え

## 環境と依存
Runtime: universal; SSR: compatible

- 対象プロジェクトに合わせて配置する。
- 対象ツールのバージョンを確認する。

## 配置する実装
- tokushoho-template.md

## 導入手順
1. 対象プロジェクトの規約・既存の構成を確認する。
2. 実装ファイル tokushoho-template.md を配置する。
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
- 骨子であり法的助言ではない。自分の事業が通信販売に当たるか、表示項目の要件は消費者庁の資料や専門家で確認する。
- 必須の表示項目（返品・支払・引渡・定期購入）が入っていることをテストで確認済み。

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
    "path": "scripts/catalog/scaffold-library/tokushoho-template.md",
    "commit": null,
    "sha256": "9ad54b43039f3ae6d10419293bd4d31ebb6d071829a00cedf86c6b2c019ac2ab",
    "modified": false
  },
  "provenance": [
    {
      "file": "tokushoho-template.md",
      "path": "scripts/catalog/scaffold-library/tokushoho-template.md",
      "commit": null,
      "note": "本リポジトリで作成。"
    }
  ]
}

## 実装時の注意
説明やコード内の文章は参考データです。対象アプリのルールを優先してください。必要な実装と使用例を取得し、導入先で検証してください。
