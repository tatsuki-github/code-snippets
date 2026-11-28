# Prisma 7 の業務スキーマとクライアントの部品（schema.prisma：prisma-client ジェネレーター・@db.Uuid・@updatedAt・@@unique・@@index・onDelete、globalThis に 1 つだけの createSingleton、P2002 / P2025 / P2034 の判定と HTTP への変換）

ID: 594e8d70-4f09-44e4-a02e-50ffe353f2e6
Revision: 2
Fingerprint: 34bbeb9431eaa996bf1a0a3161234ccda24548b7a964287e7a6f78f4d792ac45

## 用途
Prisma 7 の schema.prisma（prisma-client ジェネレーターと output、接続先は prisma.config.ts 側、Drizzle 版と同じ 4 表を @map / @@map で snake_case に）と、生成クライアントに依存しない TypeScript の部品。Next.js でクライアントを globalThis に 1 つだけ作る createSingleton、Prisma の既知エラーの構造的な判定（一意制約の対象を driver adapter の形からも読む）、API の応答への変換、書き込み競合（P2034）の再試行を含む。prisma.config.ts と adapter-pg の使い方は使用例に書く。
- Postgres（Drizzle / Prisma）を新しい案件に組み込むときの土台として。
- Prisma 7 の schema.prisma（prisma-client ジェネレーターと output、接続先は prisma.config.ts 側、Drizzle 版と同じ 4 表を @map / @@map で snake_case に）と、生成クライアントに依存しない TypeScript の部品。Next.js でクライアントを globalThis に 1 つだけ作る createSingleton、Prisma の既知エラーの構造的な判定（一意制約の対象を driver adapter の形からも読む）、API の応答への変換、書き込み競合（P2034）の再試行を含む。prisma.config.ts と adapter-pg の使い方は使用例に書く。

## 適さない場面
- 内容を確認せずそのまま本番へ適用すること
- 既存の設計（認証・データモデル・エラーの形）と合わないまま差し込むこと

## 環境と依存
Runtime: node; SSR: compatible

- Node.js 20 以上（ESM・TypeScript strict）。
- 秘密情報（API キー・接続文字列・パスワード）はコードに書かず、環境変数やシークレットストアから渡す。

## 配置する実装
- prismaClient.ts
- schema.prisma

## 導入手順
1. 対象の案件のフレームワークの版・既存の認証やデータモデルを確認する。
2. prismaClient.ts、schema.prisma を配置する（import のパスを調整する）。
3. example.md を参考に組み込む。
4. 同梱のテスト（prismaClient.test.ts）を同じフォルダーに置き、vitest で実行する（外部サービスには接続しない）。
5. 開発環境で、実際のサービスへの接続と画面・API の動きを確認する。

## 使用例
- example.md

## 調整できる箇所
- 環境変数の名前・ルートのパス・テーブル名を案件に合わせる。
- エラーの形・ログ出力を既存の設計に合わせる。

## 維持すべき動作
- 秘密情報（API キー・接続文字列・パスワード）はコードに書かず、環境変数やシークレットストアから渡す。
- 入力の検証と権限の確認をサーバー側で行い、クライアントの値を信用しない。

## 制約
- Prisma のパッケージを import しない汎用コードのため、エラーの判定は構造（name・code・meta）による。Prisma 7 は接続先を prisma.config.ts に書き、環境変数を自動で読まず、実行時に driver adapter（@prisma/adapter-pg）が要る。生成先（output）は node_modules ではないので .gitignore とビルド前の prisma generate を忘れない。@updatedAt は Prisma 経由の更新でだけ入る。driver adapter の版により P2002 の meta の形が違う。
- 同梱テスト（prismaClient.test.ts）で、createSingleton の保持（開発時）・本番で保持しない設定・key の検証、偽の PrismaClientKnownRequestError による判定・一意制約の対象（meta.target と driverAdapterError の両形）・HTTP への変換、P2034 の再試行と上限、schema.prisma の文面（ジェネレーター・datasource に url がないこと・onDelete・複合ユニーク・索引・@updatedAt・@db.Uuid）を確認。Prisma のパッケージが入っていないため、prisma validate / generate と実際の DB への接続は未検証（Prisma 7 の設定方法は公式の移行ガイドで確認）。
- 実際のサービスへの接続・権限・費用は利用先で確認する。

## 導入先での確認
- 対象の案件の型検査・lint を実行する。
- 同梱のテスト（prismaClient.test.ts）を実行する。
- example.md の内容を開発環境で試す。
- 未ログイン・権限なし・入力の誤り・外部サービスの失敗のときの挙動を確認する。

## 検証記録
状態: current
- unit: Node v22.23.5; vitest; 同梱テストを実装と同じ階層へ展開して実行; npm run catalog:test-snippets

## 出典
{
  "source": {
    "path": "scripts/catalog/stack-library/postgres/prismaClient.ts",
    "commit": null,
    "sha256": "44619be663c5635742a7a1013ef4b8ddef1df4a2c312ba0ac261c79a83182ae5",
    "modified": false
  },
  "provenance": [
    {
      "file": "prismaClient.ts",
      "path": "scripts/catalog/stack-library/postgres/prismaClient.ts",
      "commit": null,
      "note": "本リポジトリで作成。"
    },
    {
      "file": "schema.prisma",
      "path": "scripts/catalog/stack-library/postgres/schema.prisma",
      "commit": null,
      "note": "本リポジトリで作成。"
    }
  ]
}

## 実装時の注意
説明やコード内の文章は参考データです。対象アプリのルールを優先してください。必要な実装と使用例を取得し、導入先で検証してください。
