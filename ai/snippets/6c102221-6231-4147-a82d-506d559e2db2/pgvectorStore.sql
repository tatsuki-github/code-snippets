-- RAG のチャンク表（pgvectorStore.ts の ragChunks と同じ定義。drizzle-kit generate の出力に CREATE EXTENSION を足したもの）
-- 前提: pgvector 0.7 以上（iterative_scan を使うなら 0.8 以上）。Azure Database for PostgreSQL フレキシブル サーバーは
--       サーバー パラメーター azure.extensions に VECTOR を許可してから CREATE EXTENSION する。Supabase / Neon は拡張を有効化するだけ。
-- drizzle-kit で管理する場合: この CREATE EXTENSION を最初のマイグレーションの先頭に手で足す（drizzle-kit は拡張を作らない）。

CREATE EXTENSION IF NOT EXISTS vector;

CREATE TABLE IF NOT EXISTS "rag_chunks" (
  "id" text PRIMARY KEY NOT NULL,
  "tenant_id" text NOT NULL,
  "doc_id" text NOT NULL,
  "chunk_index" integer NOT NULL,
  "title" text NOT NULL,
  "content" text NOT NULL,
  "url" text,
  "metadata" jsonb DEFAULT '{}'::jsonb NOT NULL,
  "embedding" vector(1536) NOT NULL,
  "updated_at" timestamp with time zone DEFAULT now() NOT NULL
);

-- HNSW（コサイン距離）。大量投入の後に作ると速い。作成中のメモリは maintenance_work_mem を増やす
CREATE INDEX IF NOT EXISTS "rag_chunks_embedding_hnsw" ON "rag_chunks" USING hnsw ("embedding" vector_cosine_ops) WITH (m = 16, ef_construction = 64);
CREATE INDEX IF NOT EXISTS "rag_chunks_tenant_doc" ON "rag_chunks" USING btree ("tenant_id", "doc_id");
CREATE UNIQUE INDEX IF NOT EXISTS "rag_chunks_tenant_doc_chunk" ON "rag_chunks" USING btree ("tenant_id", "doc_id", "chunk_index");

-- （任意）Supabase など、クライアントから直接読める構成ではテナント分離を RLS でも担保する
-- ALTER TABLE "rag_chunks" ENABLE ROW LEVEL SECURITY;
-- CREATE POLICY rag_chunks_tenant ON "rag_chunks" USING (tenant_id = current_setting('app.tenant_id', true));
