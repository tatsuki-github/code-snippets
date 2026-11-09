import { rentalCharge } from './rentalFee';

// 日曜は課金しない。日額 1,000 円、週額(6 課金日)5,000 円、月額(26 課金日)18,000 円
const terms = { dailyRate: 1000, blocks: [{ days: 6, rate: 5000, label: '週額' }, { days: 26, rate: 18000, label: '月額' }] };
const noSunday = (d: string) => new Date(`${d}T00:00:00Z`).getUTCDay() === 0;
console.log(rentalCharge({ outOn: '2026-11-02', returnOn: '2026-11-14' }, terms, noSunday)); // 2 週間(日曜を除く 12 日)= 週額 2 つ
console.log(rentalCharge({ outOn: '2026-11-02', returnOn: '2026-11-20', plannedReturnOn: '2026-11-14' }, terms, noSunday).overdue); // 延滞 6 日分
