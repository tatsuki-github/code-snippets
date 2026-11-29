import { checkGlossary, protectTerms } from './glossaryTranslation';

const glossary = [{ source: '見積書', target: 'quotation', forbidden: ['estimate', 'quote'] }, { source: '請求書', target: 'invoice' }];

// 翻訳前に用語を目印に置き換え、翻訳後に決まった訳語へ戻す
const p = protectTerms('見積書を確認してから請求書を送ります。', glossary);
console.log(p.text); // ⟦0⟧を確認してから⟦1⟧を送ります。
const translated = 'I will send ⟦1⟧ after checking ⟦0⟧.'; // 機械翻訳の結果（目印はそのまま残る）
console.log(p.restore(translated)); // { text: 'I will send invoice after checking quotation.', missing: [] }

// 翻訳後の検査: 禁止訳が混じっていないか
console.log(checkGlossary('見積書を送ります', 'I will send the estimate.', glossary)); // missing-target と forbidden
