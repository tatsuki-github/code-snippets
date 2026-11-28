# error.tsx / global-error / not-found / loading の雛形（Next.js 16.4：error は unknown・retry と reset・digest のお問い合わせ番号・通知の差し込み口）

ID: 56a309ea-02ef-4047-ab33-1e1534eef068
Revision: 1
Fingerprint: 453fbeb9311fb4724a308657ff28edacffbaf821516c08a53659f4f2c6abfcd6

## 用途
App Router のエラー境界と読み込み中・404 の表示部品を 1 つのファイルにまとめる。Next.js 16.4 の props（error: unknown・retry・reset）に合わせ、describeError で本番では内部の message を伏せて digest（お問い合わせ番号）だけを見せ、表示時に onReport を 1 回呼ぶ。global-error 用に html / body を持つ版、not-found と loading（読み上げ対応の骨組み）を含む。
- Next.js App Routerを新しい案件に組み込むときの土台として。
- App Router のエラー境界と読み込み中・404 の表示部品を 1 つのファイルにまとめる。Next.js 16.4 の props（error: unknown・retry・reset）に合わせ、describeError で本番では内部の message を伏せて digest（お問い合わせ番号）だけを見せ、表示時に onReport を 1 回呼ぶ。global-error 用に html / body を持つ版、not-found と loading（読み上げ対応の骨組み）を含む。

## 適さない場面
- 内容を確認せずそのまま本番へ適用すること
- 既存の設計（認証・データモデル・エラーの形）と合わないまま差し込むこと

## 環境と依存
Runtime: universal; SSR: compatible
- next: ^16.4.6 (runtime) next/link。
- react: ^19.2.1 (runtime) useEffect・useRef。
- Node.js 20 以上・React 19（TypeScript strict）。npm install next react。
- 秘密情報（API キー・接続文字列・パスワード）はコードに書かず、環境変数やシークレットストアから渡す。

## 配置する実装
- errorBoundaries.tsx

## 導入手順
1. 対象の案件のフレームワークの版・既存の認証やデータモデルを確認する。
2. errorBoundaries.tsx を配置する（import のパスを調整する）。
3. example.tsx を参考に組み込む。
4. 同梱のテスト（errorBoundaries.test.ts）を同じフォルダーに置き、vitest で実行する（外部サービスには接続しない）。
5. 開発環境で、実際のサービスへの接続と画面・API の動きを確認する。

## 使用例
- example.tsx

## 調整できる箇所
- 環境変数の名前・ルートのパス・テーブル名を案件に合わせる。
- エラーの形・ログ出力を既存の設計に合わせる。

## 維持すべき動作
- 秘密情報（API キー・接続文字列・パスワード）はコードに書かず、環境変数やシークレットストアから渡す。
- 入力の検証と権限の確認をサーバー側で行い、クライアントの値を信用しない。

## 制約
- Next.js 16.4 ではエラー境界の props が { error: unknown; retry; reset } になり、以前の { error: Error & { digest }; reset } とは違う（古い版では retry がないので reset を使う）。error.tsx は同じセグメントの layout.tsx のエラーは捕まえない。global-error は root layout の代わりに描くのでグローバルの CSS が効かず、metadata も使えない。
- 同梱テスト（errorBoundaries.test.ts、jsdom・@testing-library/react）で、本番と開発での文言の出し分け、digest の表示、retry / reset のボタン、onReport が再描画でも 1 回だけであること、not-found のリンク、loading の role=status と行数の上限を確認。実際の Next.js のエラー境界への組み込みは未検証。
- 実際のサービスへの接続・権限・費用は利用先で確認する。

## 導入先での確認
- 対象の案件の型検査・lint を実行する。
- 同梱のテスト（errorBoundaries.test.ts）を実行する。
- example.tsx の内容を開発環境で試す。
- 未ログイン・権限なし・入力の誤り・外部サービスの失敗のときの挙動を確認する。

## 検証記録
状態: current
- unit: Node v22.23.5; vitest; 同梱テストを実装と同じ階層へ展開して実行; npm run catalog:test-snippets

## 出典
{
  "source": {
    "path": "scripts/catalog/stack-library/nextjs/errorBoundaries.tsx",
    "commit": null,
    "sha256": "380d1c9c0af02da6b9004cf60dae248e95d0e79fb1467c7a2bede8a0678cfa41",
    "modified": false
  },
  "provenance": [
    {
      "file": "errorBoundaries.tsx",
      "path": "scripts/catalog/stack-library/nextjs/errorBoundaries.tsx",
      "commit": null,
      "note": "本リポジトリで作成。"
    }
  ]
}

## 実装時の注意
説明やコード内の文章は参考データです。対象アプリのルールを優先してください。必要な実装と使用例を取得し、導入先で検証してください。
