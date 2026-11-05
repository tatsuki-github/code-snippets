import { VectorStore } from './vectorSearch';

const store = new VectorStore<{ text: string; tenantId: string }>();
store.upsert('a', [1, 0, 0], { text: '返品について', tenantId: 't1' });
store.upsert('b', [0.9, 0.1, 0], { text: '返金について', tenantId: 't1' });
store.upsert('c', [0, 1, 0], { text: '配送について', tenantId: 't2' });

// 埋め込みベクトルは埋め込み API で生成する（質問と文書で同じモデル・同じ次元）
console.log(store.search([1, 0.05, 0], 2, { filter: (m) => m.tenantId === 't1' }).map((h) => h.metadata.text));
