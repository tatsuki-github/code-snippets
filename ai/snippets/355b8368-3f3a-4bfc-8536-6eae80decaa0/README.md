# useRealtimeTable（Supabase Realtime の postgres_changes を状態に反映：INSERT / UPDATE / DELETE・filter・再接続時の取り直しと取得中の変更の適用・unmount で removeChannel）と presence の useRoomPresence

ID: 355b8368-3f3a-4bfc-8536-6eae80decaa0
Revision: 1
Fingerprint: 62ba2ea50ad19ceaf942d6e9171ffb41f7bb7a58b950839dedc257ed8d8ee816

## 用途
Supabase Realtime の postgres_changes を購読し、テーブルの行を React の状態に保つフック。購読が SUBSCRIBED になるたびに一覧を取り直して切断中の取りこぼしを埋め、取り直しの最中に届いた変更はその結果の上に適用し直す。主キーでの置き換え・削除、並べ替え、filter の安全な組み立て、アンマウント・条件の変更での removeChannel と遅れた結果の破棄を行う。同じ部屋を開いている利用者を presence で返す useRoomPresence を含む。
- Supabaseを新しい案件に組み込むときの土台として。
- Supabase Realtime の postgres_changes を購読し、テーブルの行を React の状態に保つフック。購読が SUBSCRIBED になるたびに一覧を取り直して切断中の取りこぼしを埋め、取り直しの最中に届いた変更はその結果の上に適用し直す。主キーでの置き換え・削除、並べ替え、filter の安全な組み立て、アンマウント・条件の変更での removeChannel と遅れた結果の破棄を行う。同じ部屋を開いている利用者を presence で返す useRoomPresence を含む。

## 適さない場面
- 内容を確認せずそのまま本番へ適用すること
- 既存の設計（認証・データモデル・エラーの形）と合わないまま差し込むこと

## 環境と依存
Runtime: browser; SSR: client-only
- react: ^19.3.0 (runtime) useEffect・useState などを使う。
- @supabase/supabase-js: ^2.119.2 (runtime) 型（SupabaseClient・RealtimeChannel・RealtimePostgresChangesPayload）だけを import する。
- Node.js 20 以上（ESM・TypeScript strict）。npm install react @supabase/supabase-js。
- 秘密情報（API キー・接続文字列・パスワード）はコードに書かず、環境変数やシークレットストアから渡す。

## 配置する実装
- useRealtimeTable.ts

## 導入手順
1. 対象の案件のフレームワークの版・既存の認証やデータモデルを確認する。
2. useRealtimeTable.ts を配置する（import のパスを調整する）。
3. example.tsx を参考に組み込む。
4. 同梱のテスト（useRealtimeTable.test.ts）を同じフォルダーに置き、vitest で実行する（外部サービスには接続しない）。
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
- テーブルを supabase_realtime の publication に追加する必要がある。RLS が効き、ログイン中の利用者が select できる行の変更だけが届く。DELETE には filter が効かず、old には主キーしか入らない（replica identity full で全列）。変更の配信は行ごとに RLS を評価するので、購読者が多い表では負荷が高い（多いなら Broadcast を検討）。fetchRows は filter と同じ条件で絞る。client は描画ごとに変えない（変えると購読し直す）。presence の meta は同じ部屋の全員に配られるので個人情報を入れない。
- 同梱テスト（useRealtimeTable.test.ts、jsdom と @testing-library/react の renderHook）で、偽の channel を使い、applyChange の各イベント・他テナントの DELETE・重複 INSERT、filter の組み立てと拒否、SUBSCRIBED での取得と変更の反映・unmount での removeChannel、エラー後の再接続での取り直しと取得中の変更の適用、取得の失敗・unmount 後に返った結果の破棄と AbortSignal、enabled と filter の変更での購読し直し、presence の track と sync での参加者の一覧を確認。実際の Supabase Realtime への接続は未検証。
- 実際のサービスへの接続・権限・費用は利用先で確認する。

## 導入先での確認
- 対象の案件の型検査・lint を実行する。
- 同梱のテスト（useRealtimeTable.test.ts）を実行する。
- example.tsx の内容を開発環境で試す。
- 未ログイン・権限なし・入力の誤り・外部サービスの失敗のときの挙動を確認する。

## 検証記録
状態: current
- unit: Node v22.23.5; vitest; 同梱テストを実装と同じ階層へ展開して実行; npm run catalog:test-snippets

## 出典
{
  "source": {
    "path": "scripts/catalog/stack-library/supabase/useRealtimeTable.ts",
    "commit": null,
    "sha256": "ebd4d7b682fc8a9f788c26c75a98c53051a3ffcd04a5c866fd4315587039a6f1",
    "modified": false
  },
  "provenance": [
    {
      "file": "useRealtimeTable.ts",
      "path": "scripts/catalog/stack-library/supabase/useRealtimeTable.ts",
      "commit": null,
      "note": "本リポジトリで作成。"
    }
  ]
}

## 実装時の注意
説明やコード内の文章は参考データです。対象アプリのルールを優先してください。必要な実装と使用例を取得し、導入先で検証してください。
