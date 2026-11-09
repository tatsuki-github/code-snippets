import { describe, expect, it } from 'vitest';
import { judgeDeduction, summarizeDeduction, TRANSITION_DEFAULT } from '../scripts/catalog/biz-library/invoiceDeduction';

const reg = (d: string) => (d === '7000012050002' ? { registeredOn: '2024-04-01', revokedOn: '2026-12-01' } : null);
const base = { date: '2026-11-05', amount: 11000, rate: 10 as const, documentSaved: true };
const T = 'T7000012050002';

describe('適格請求書', () => {
  it('登録期間内は 100%', () => { const j = judgeDeduction({ ...base, invoiceNo: T }, { registry: reg }); expect(j).toMatchObject({ basis: 'qualified', tax: 1000, deductible: 1000, pct: 100 }); });
  it('登録日の前日は不可、登録日と当日は可（境界）', () => {
    expect(judgeDeduction({ ...base, date: '2024-03-31', invoiceNo: T }, { registry: reg }).basis).toBe('transitional');
    expect(judgeDeduction({ ...base, date: '2024-04-01', invoiceNo: T }, { registry: reg }).basis).toBe('qualified');
  });
  it('失効日以後は不可、前日は可', () => {
    expect(judgeDeduction({ ...base, date: '2026-11-30', invoiceNo: T }, { registry: reg }).basis).toBe('qualified');
    expect(judgeDeduction({ ...base, date: '2026-12-01', invoiceNo: T }, { registry: reg }).basis).toBe('transitional');
  });
  it('未登録の番号・形式の誤り・書類なしは適格にしない', () => {
    expect(judgeDeduction({ ...base, invoiceNo: 'T1234567890123' }, { registry: reg }).reasons.join()).toContain('未登録');
    expect(judgeDeduction({ ...base, invoiceNo: 'T123' }, { registry: reg }).reasons.join()).toContain('形式');
    expect(judgeDeduction({ ...base, invoiceNo: T, documentSaved: false }, { registry: reg }).basis).toBe('none');
  });
  it('registry が undefined（未照会）を返すときは暫定の適格で unverified、null は未登録', () => {
    expect(judgeDeduction({ ...base, invoiceNo: T }, { registry: () => undefined })).toMatchObject({ basis: 'qualified', unverified: true });
    expect(judgeDeduction({ ...base, invoiceNo: T }, { registry: () => null }).basis).toBe('transitional');
  });
  it('registry が無いときは通すが unverified', () => { const j = judgeDeduction({ ...base, invoiceNo: T }); expect(j).toMatchObject({ basis: 'qualified', unverified: true }); });
  it('全角・ハイフンの番号も受ける', () => { expect(judgeDeduction({ ...base, invoiceNo: 'Ｔ7000-0120-50002' }, { registry: reg }).basis).toBe('qualified'); });
});

describe('少額特例・帳簿のみ', () => {
  it('1 万円未満は 100%（9,999 円は可、10,000 円は不可）、書類は不要', () => {
    expect(judgeDeduction({ ...base, amount: 9999, documentSaved: false }, { smallAmount: true })).toMatchObject({ basis: 'small_amount', tax: 909, deductible: 909 });
    expect(judgeDeduction({ ...base, amount: 10000 }, { smallAmount: true }).basis).toBe('transitional');
  });
  it('少額特例は対象の事業者だけ、期限の最終日まで', () => {
    expect(judgeDeduction({ ...base, amount: 5000 }, {}).basis).toBe('transitional');
    expect(judgeDeduction({ ...base, date: '2029-09-30', amount: 5000 }, { smallAmount: true }).basis).toBe('small_amount');
    expect(judgeDeduction({ ...base, date: '2029-10-01', amount: 5000, documentSaved: false }, { smallAmount: true }).basis).toBe('none');
  });
  it('3 万円未満の電車賃は帳簿のみ、3 万円以上は不可', () => {
    expect(judgeDeduction({ ...base, amount: 29999, kind: 'publicTransport', documentSaved: false }).basis).toBe('book_only');
    const j = judgeDeduction({ ...base, amount: 30000, kind: 'publicTransport', documentSaved: false });
    expect(j.basis).toBe('none'); expect(j.reasons[0]).toContain('3 万円以上');
  });
  it('出張旅費・通勤手当・回収される入場券は金額に関わらず帳簿のみ', () => {
    for (const kind of ['travelAllowance', 'commute', 'ticket'] as const) expect(judgeDeduction({ ...base, amount: 120000, kind, documentSaved: false }).basis).toBe('book_only');
  });
});

describe('経過措置・その他', () => {
  it('取引日で 80 → 70 → 50 → 30 → 0（境界）', () => {
    const pct = (date: string) => judgeDeduction({ ...base, date }).pct;
    expect([pct('2026-09-30'), pct('2026-10-01'), pct('2028-09-30'), pct('2028-10-01'), pct('2030-09-30'), pct('2030-10-01'), pct('2031-09-30'), pct('2031-10-01')]).toEqual([80, 70, 70, 50, 50, 30, 30, 0]);
  });
  it('70% は税額 1000 円で 700 円、書類が無いと 0', () => {
    expect(judgeDeduction(base)).toMatchObject({ basis: 'transitional', deductible: 700 });
    expect(judgeDeduction({ ...base, documentSaved: false }).basis).toBe('none');
  });
  it('割合の表は差し替えられる', () => { expect(judgeDeduction(base, { transitional: [{ from: '2023-10-01', to: '2030-09-30', pct: 80 }] }).deductible).toBe(800); });
  it('2023-10-01 より前は 100%、非課税は 0', () => {
    expect(judgeDeduction({ ...base, date: '2023-09-30' }).basis).toBe('pre_invoice');
    expect(judgeDeduction({ ...base, rate: 0 })).toMatchObject({ basis: 'nontaxable', tax: 0, deductible: 0 });
  });
  it('書類の税額があれば優先、軽減税率 8%', () => {
    expect(judgeDeduction({ ...base, amount: 5400, rate: 8 }).tax).toBe(400);
    expect(judgeDeduction({ ...base, taxShown: 999 }).tax).toBe(999);
  });
  it('入力の検査', () => {
    expect(() => judgeDeduction({ ...base, date: '2026-13-01' })).toThrow(RangeError);
    expect(() => judgeDeduction({ ...base, amount: 1.5 })).toThrow(RangeError);
    expect(() => judgeDeduction({ ...base, taxShown: 20000 })).toThrow(RangeError);
  });
  it('既定の表は連続している', () => { for (let i = 1; i < TRANSITION_DEFAULT.length; i++) expect(new Date(`${TRANSITION_DEFAULT[i]!.from}T00:00:00Z`).getTime() - new Date(`${TRANSITION_DEFAULT[i - 1]!.to}T00:00:00Z`).getTime()).toBe(86400000); });
});

describe('集計', () => {
  it('経過措置は合算してから切り捨てる（明細ごとの切り捨てと異なる）', () => {
    const items = [1, 2, 3].map(() => judgeDeduction({ ...base, amount: 1100 })); // 税 100 ×3、各 70 → 70×3
    const each = [judgeDeduction({ ...base, amount: 1078 }), judgeDeduction({ ...base, amount: 1078 })]; // 税 98: 各 floor(68.6)=68、合算 196×0.7=137.2→137
    expect(summarizeDeduction(items)).toMatchObject({ tax: 300, deductible: 210, nonDeductible: 90 });
    expect(each.map((x) => x.deductible)).toEqual([68, 68]);
    expect(summarizeDeduction(each).deductible).toBe(137);
  });
  it('税率・根拠の混在', () => {
    const s = summarizeDeduction([judgeDeduction({ ...base, invoiceNo: T }, { registry: reg }), judgeDeduction({ ...base, amount: 1080, rate: 8 }), judgeDeduction({ ...base, rate: 0 })]);
    expect(s.byRate.map((r) => r.rate)).toEqual([10, 8, 0]);
    expect(s).toMatchObject({ tax: 1080, deductible: 1056, nonDeductible: 24 }); // 1000 + floor(80×0.7)=56
  });
});
