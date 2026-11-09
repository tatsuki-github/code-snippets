import { baseWorld } from './base';
export { PW, jst } from './base';
export async function world(start = '2026-11-09T10:00:00') {
  const w = await baseWorld(start, [['admin@x.example.com', 'admin'], ['st@x.example.com', 'staff']]);
  const admin = w.clients['admin@x.example.com']!; const st = w.clients['st@x.example.com']!;
  const site = (await admin.post('/api/sites', { name: '本社' })).body.id as number;
  /** 係数(出典つき): 電気(ロケーション)0.437・電気(マーケット)0.3 kg/kWh、軽油と都市ガス(温対法の算定式) */
  const factors = async () => {
    const f = (b: object) => admin.post('/api/factors', { validFrom: '2026-01', source: '環境省 2026 年度', ...b });
    await f({ code: 'electricity', unit: 'kWh', kgPerUnit: 0.437 }); await f({ code: 'electricity_market', unit: 'kWh', kgPerUnit: 0.3 });
    await f({ code: 'diesel', unit: 'L', heatGJPerUnit: 0.0377, carbonTPerGJ: 0.0187 }); await f({ code: 'city_gas', unit: 'm3', heatGJPerUnit: 0.0448, carbonTPerGJ: 0.0136 });
    await f({ code: 'train', unit: 'km', kgPerUnit: 0.0185 });
  };
  const act = (body: object) => st.post('/api/activities', { siteId: site, period: '2026-04', scope: 1, ...body });
  return { ...w, admin, st, site, factors, act };
}
