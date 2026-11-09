import { agingReport, limitationStatus } from './receivables';

// 期限 2026-10-31 の売掛金は 2031-10-31 の終了で時効が完成する
console.log(limitationStatus({ dueOn: '2026-10-31' }, [], '2026-11-09'));
// 2028-06-01 に一部を弁済(承認) → その翌日から新たに 5 年
console.log(limitationStatus({ dueOn: '2026-10-31' }, [{ kind: 'acknowledge', on: '2028-06-01' }], '2028-06-02').expiresOn); // 2033-06-01

console.log(agingReport([{ customerId: 'A', dueOn: '2026-08-31', balance: 100000 }, { customerId: 'A', dueOn: '2026-10-31', balance: 50000 }], '2026-11-09').total);
