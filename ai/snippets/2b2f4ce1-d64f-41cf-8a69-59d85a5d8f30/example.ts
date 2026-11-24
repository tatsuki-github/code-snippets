import { hashSample, reservoirSample, seededRandom, stratifiedSample } from './sampling';

type Invoice = { id: string; dept: string; amount: number };
const invoices: Invoice[] = Array.from({ length: 1000 }, (_, i) => ({ id: `INV-${i}`, dept: ['営業', '開発', '総務'][i % 10 === 0 ? 2 : i % 3 === 0 ? 1 : 0]!, amount: (i * 7919) % 500_000 }));

// 監査用: 部署ごとに比例配分で 50 件、どの部署からも最低 5 件。seed を記録しておけば同じ標本を再抽出できる
const audit = stratifiedSample(invoices, (x) => x.dept, { total: 50, minPerStratum: 5, random: seededRandom(20261124) });
console.log(audit.population, audit.allocation, audit.sample.length);

// 件数の分からない巨大ファイルから 10 件だけ目視確認する
console.log(reservoirSample(invoices.values(), 10, seededRandom(1)).map((x) => x.id));

// 「5% の利用者だけ新しい集計を試す」をどの処理でも同じ人にする
console.log(invoices.filter((x) => hashSample(x.id, 0.05, 'new-report')).length); // 約 50
