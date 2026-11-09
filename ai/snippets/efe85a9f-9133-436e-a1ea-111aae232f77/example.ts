import { allocate, compareAllocation, fitCurve, marginalCpa } from './channelMix';

// 過去の週次の実績(出稿額と応募数)から、媒体ごとの曲線を当てはめる
const indeed = fitCurve([{ spend: 100_000, conv: 16 }, { spend: 200_000, conv: 22 }, { spend: 300_000, conv: 27 }, { spend: 400_000, conv: 32 }]);
const wantedly = fitCurve([{ spend: 100_000, conv: 9 }, { spend: 200_000, conv: 13 }, { spend: 300_000, conv: 15 }]);
console.log(indeed, wantedly.beta);
const channels = [{ id: 'indeed', curve: indeed, min: 100_000 }, { id: 'wantedly', curve: wantedly, min: 100_000, max: 500_000 }];
const { allocation, expectedConv } = allocate(channels, 800_000, { step: 10_000 });
console.log(allocation, expectedConv); // 総予算 80 万円を、成果が最大になるように
console.log(marginalCpa(indeed, allocation.indeed!), compareAllocation(channels, { indeed: 400_000, wantedly: 400_000 }, allocation));
