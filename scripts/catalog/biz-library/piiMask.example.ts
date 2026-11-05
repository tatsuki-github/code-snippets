import { maskPii } from './piiMask';

const { text, restore } = maskPii('山田（taro@example.com / 090-1234-5678）からの問い合わせです。カードは 4111 1111 1111 1111');
console.log(text); // 山田（[EMAIL_1] / [PHONE_1]）… カードは [CARD_1]
// LLM へ text を送り、返ってきた回答に含まれるプレースホルダーを元に戻す
console.log(restore('[EMAIL_1] 宛に返信します'));
