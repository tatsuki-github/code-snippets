import { TextIndex } from './textSearch';
import { chunkText } from './chunkText';

// マニュアルを分割して索引に入れ、質問に近い箇所を取り出す（結果は RAG の資料として LLM に渡す）
const manual = '返金の手順\nお客様から返金の依頼があった場合は、本人確認の後、注文番号を確認し、返金手続きを行います。\n\n解約の手順\n解約は契約者本人からの申し出のみ受け付けます。';
const index = new TextIndex<{ title: string }>();
chunkText(manual, { maxChars: 60, overlap: 10 }).forEach((c, i) => index.add(`m1-${i}`, c.text, { title: '対応マニュアル' }));
console.log(index.search('返金をお願いされた時の流れ', { limit: 3 }).map((h) => h.id));
