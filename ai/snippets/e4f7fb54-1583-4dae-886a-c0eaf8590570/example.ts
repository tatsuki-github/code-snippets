import { activityEmission, coverage, fuelEmissionKg, intensity, rollup, scope2, targetProgress } from './emissions';

console.log(fuelEmissionKg(200, { heatGJPerUnit: 0.0377, carbonTPerGJ: 0.0187 })); // 軽油 200 L → 517 kg-CO2（温対法の算定式）
console.log(scope2({ kWh: 10_000, locationKgPerKWh: 0.437, marketKgPerKWh: 0.3, certificateKWh: 2_000 })); // ロケーション 4,370 / マーケット 2,400
console.log(activityEmission(1.5, 'MWh', { unit: 'kWh', kgPerUnit: 0.437 })); // 単位を換算して 655.5
console.log(rollup([{ period: '2026-04', scope: 1, kg: 517 }, { period: '2026-04', scope: 2, kg: 4370 }, { period: '2026-05', scope: 2, kg: 4000 }], 'scope'));
console.log(intensity(8887, 120), targetProgress({ baseKg: 100_000, currentKg: 85_000, targetReductionPct: 42, baseYear: 2013, targetYear: 2030, currentYear: 2026 }));
console.log(coverage([{ period: '2026-04', scope: 2, kg: 1 }, { period: '2026-06', scope: 2, kg: 1 }], ['2026-04', '2026-05', '2026-06'])); // { 'Scope 2': ['2026-05'] }
