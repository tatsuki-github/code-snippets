/**
 * Portable Nova Multimodal Embeddings constants.
 */

export const NOVA_EMBEDDING_MODEL_IDS = Object.freeze([
  'amazon.nova-2-multimodal-embeddings-v1:0',
] as const);

export type NovaEmbeddingModelId = (typeof NOVA_EMBEDDING_MODEL_IDS)[number];

export const NOVA_EMBEDDING_MODEL_ID: NovaEmbeddingModelId =
  NOVA_EMBEDDING_MODEL_IDS[0];

export const NOVA_EMBEDDING_REGION = 'us-east-1';

export const NOVA_EMBEDDING_DIMENSIONS = Object.freeze([
  256, 384, 1024, 3072,
] as const);

export const NOVA_EMBEDDING_DIMENSION = 3072;

export const NOVA_EMBEDDING_PURPOSE_INDEX = 'GENERIC_INDEX';
export const NOVA_EMBEDDING_PURPOSE_QUERY = 'GENERIC_RETRIEVAL';

/** Stay under schema max 8192 chars */
export const NOVA_MAX_TEXT_CHARS = 7800;

export const NOVA_SCHEMA_VERSION = 'nova-multimodal-embed-v1';

/** Chatbot vector search default top-K（GET limit 既定と揃える） */
export const NOVA_SEARCH_TOP_K = 20;

/**
 * RAG 回答時に Converse / vision へ載せる IMAGE ヒット上限。
 * 検証 CLI（rd-nova-multimodal-embeddings）の NOVA_RAG_MAX_IMAGES と揃える。
 */
export const NOVA_RAG_MAX_IMAGES = 20;

export const NOVA_ON_DEMAND_PRICING_USD = Object.freeze({
  textPerMillionTokensUsd: 0.135,
  standardImageUsd: 0.00006,
  documentImageUsd: 0.0006,
});

export const NOVA_VECTOR_SEARCH_EMBEDDING_DIMENSIONS: Readonly<
  Record<string, number>
> = Object.freeze(
  Object.fromEntries(
    NOVA_EMBEDDING_MODEL_IDS.map((id) => [id, NOVA_EMBEDDING_DIMENSION])
  )
);
