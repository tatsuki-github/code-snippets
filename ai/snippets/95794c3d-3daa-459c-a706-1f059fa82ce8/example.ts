import { buildInvoice, isValid, parseInvoice, validateInvoice, type Invoice } from './jpPintInvoice';

const inv: Invoice = {
  number: 'INV-2026-0001', issueDate: '2026-11-09', dueDate: '2026-12-25', currency: 'JPY', period: { start: '2026-10-01', end: '2026-10-31' },
  seller: { name: '株式会社サンプル', endpoint: { scheme: '0221', id: 'T7000012050002' }, taxId: 'T7000012050002', postalCode: '100-0001', street: '千代田 1-1', city: '千代田区', country: 'JP' },
  buyer: { name: '買い手商事株式会社', country: 'JP' },
  lines: [
    { id: '1', name: '保守作業', quantity: 10, unit: 'HUR', unitPrice: 8000, category: 'S', rate: 10 },
    { id: '2', name: '弁当', quantity: 20, unit: 'C62', unitPrice: 500, category: 'S', rate: 8 }, // 軽減税率
  ],
};
const { xml, totals } = buildInvoice(inv); // 税率ごとに 1 回だけ端数処理
console.log(totals.taxTotal, totals.payable); // 8800 98800（80000×10% + 10000×8% = 8000 + 800）
console.log(validateInvoice(parseInvoice(xml))); // []（規則の違反なし）
console.log(isValid(validateInvoice(parseInvoice(xml.replace('<cbc:TaxAmount currencyID="JPY">8000<', '<cbc:TaxAmount currencyID="JPY">7000<')))) ); // false（税額が範囲外）
