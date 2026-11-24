import { detectLanguage, splitByLanguage } from './languageDetect';

// 問い合わせを言語で振り分ける
for (const q of ['注文した商品がまだ届きません', 'I have not received my order yet', '我还没有收到我的订单', '주문한 상품이 아직 도착하지 않았습니다', '¿Dónde está mi pedido? No lo he recibido']) {
  console.log(detectLanguage(q).lang, q); // ja / en / zh / ko / es
}

// 回答の言語が質問と合っているかを確かめる（日本語の質問に英語で答えていないか）
const question = '返品の手順を教えてください';
const answer = 'You can return the item within 30 days.';
if (detectLanguage(question).lang !== detectLanguage(answer).lang) console.log('回答の言語が質問と違うので、日本語で作り直す');

console.log(splitByLanguage('この機能は便利です。However, the API key is required. 設定画面から発行してください。'));
// [{ lang: 'ja', ... }, { lang: 'en', ... }, { lang: 'ja', ... }]
