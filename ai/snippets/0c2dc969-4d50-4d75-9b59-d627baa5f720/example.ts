import { findNearDuplicates, hammingDistance, simhash } from './nearDuplicate';

// RAG に取り込む社内文書。版違い・コピーが混ざっている
const docs = [
  { id: 'rule-v1', text: '経費精算は毎月25日までに申請してください。領収書の原本を添付すること。' },
  { id: 'rule-v2', text: '経費精算は毎月25日までに申請してください。領収書の原本を必ず添付すること。' },
  { id: 'rule-copy', text: '経費精算は毎月25日までに申請してください。 領収書の原本を添付すること。' },
  { id: 'travel', text: '出張の申請は、出発の3営業日前までにワークフローで行ってください。' },
];

const r = findNearDuplicates(docs, { threshold: 0.7, ngram: 4 });
console.log(r.clusters); // [{ kept: 'rule-v2', duplicates: ['rule-copy', 'rule-v1'] }]（最も長い版を残す）
console.log(r.keep); // ['rule-v2', 'travel'] → これだけを埋め込みに回す

// 短い文の変更検知は SimHash の距離で
console.log(hammingDistance(simhash(docs[0]!.text), simhash(docs[1]!.text))); // 小さい（数ビット）
