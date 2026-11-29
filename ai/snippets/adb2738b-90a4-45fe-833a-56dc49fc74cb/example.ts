import { Categorizer, summarize } from './categorizeTransactions';

const c = new Categorizer([
  { category: '食費', keywords: ['セブンイレブン', 'ファミリーマート', 'ローソン', 'マクドナルド'] },
  { category: '交通費', keywords: ['JR東日本', 'モバイルSuica', 'タクシー'] },
  { category: '通信費', keywords: ['NTTドコモ', 'ソフトバンク'] },
  { category: '交際費', keywords: ['居酒屋'], priority: 1 },
]);
const txs = [
  { id: '1', description: 'ｾﾌﾞﾝｲﾚﾌﾞﾝ ｼﾝｼﾞｭｸ 1234', amount: -580 },
  { id: '2', description: 'モバイルSuica チャージ', amount: -3000 },
  { id: '3', description: 'カ）ヤマダ商店', amount: -12000 },
];
c.learn('カ）ヤマダ商店', '仕入'); // 利用者の訂正を覚える
console.log(summarize(c.classifyAll(txs)));
