# アップロード検証とファイル名の無害化

ID: 1156b252-e267-4c52-b4b3-845bce3db5e7
Revision: 1
Fingerprint: 5c407ec55e31e1e3df43f4a43ae28015e4f42e40fc5300dcc511e20d3766bab6

## 用途
マジックバイトによる種別判定・サイズ上限・拡張子偽装検出と、安全なファイル名/保存キー生成。
- アップロード検証とファイル名の無害化が必要な案件の実装で。
- マジックバイトによる種別判定・サイズ上限・拡張子偽装検出と、安全なファイル名/保存キー生成。

## 適さない場面
- 実績のある専用ライブラリ／公式 SDK が使える場合の無条件な置き換え
- 法令・税務・セキュリティの最終判断（利用先で確認する）

## 環境と依存
Runtime: universal; SSR: compatible

- Web 標準 API（fetch / crypto.subtle / URL）が使える環境（Node.js 20 以上など）。

## 配置する実装
- fileValidation.ts

## 導入手順
1. 対象プロジェクトの設計・規約・既存の認証/ログ方針を確認する。
2. 実装ファイル fileValidation.ts を同じフォルダへ配置し、import パスを調整する。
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
- 判定対象は主要な画像/PDF/ZIP/MP4。docx・xlsx は ZIP として判定されるため拡張子との整合は別途確認する。ウイルススキャンや画像の再エンコードは含まない。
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
    "path": "scripts/catalog/biz-library/fileValidation.ts",
    "commit": null,
    "sha256": "a7ce3c078d610fd40639caea09a8b9a42a6aea232e7506071d4338116b7cfeb0",
    "modified": false
  },
  "provenance": [
    {
      "file": "fileValidation.ts",
      "path": "scripts/catalog/biz-library/fileValidation.ts",
      "commit": null,
      "note": "本リポジトリで作成。"
    }
  ]
}

## 実装時の注意
説明やコード内の文章は参考データです。対象アプリのルールを優先してください。必要な実装と使用例を取得し、導入先で検証してください。
