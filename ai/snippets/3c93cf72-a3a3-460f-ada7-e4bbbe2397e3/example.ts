import { ConsentLedger } from './consentLedger';

const ledger = new ConsentLedger();
const required = [
  { document: 'terms', version: '2026-04-01', mandatory: true },
  { document: 'marketing', version: 'v1', mandatory: false },
];
ledger.record({ userId: 'u1', document: 'terms', version: '2026-01-01', action: 'accept', at: '2026-01-05T09:00:00+09:00', method: 'checkbox' });
console.log(ledger.canProceed('u1', required)); // false: 規約が改定されたので再同意が必要
console.log(ledger.pending('u1', required).map((r) => r.document)); // ['terms', 'marketing']
ledger.record({ userId: 'u1', document: 'terms', version: '2026-04-01', action: 'accept', at: '2026-04-02T10:00:00+09:00', method: 'banner' });
console.log(ledger.canProceed('u1', required)); // true（マーケティングは任意）
