import { describe, expect, it } from 'vitest';
import { parse, v } from '../scripts/catalog/scaffold-library/validateInput';

const Q = v.discriminated('kind', {
  single: v.object({ answer: v.string() }),
  multiple: v.object({ answer: v.array(v.string(), { min: 1 }) }),
});

describe('validateInput: discriminated', () => {
  it('kind でスキーマを選び、結果に kind を入れる。未定義キーは捨てる', () => {
    expect(parse(Q, { kind: 'single', answer: 'a', extra: 1 })).toEqual({ ok: true, value: { kind: 'single', answer: 'a' } });
    expect(parse(Q, { kind: 'multiple', answer: ['a'] })).toEqual({ ok: true, value: { kind: 'multiple', answer: ['a'] } });
  });
  it('未知の種類・__proto__ などは kind の項目で 422 相当、選んだスキーマの誤りはその項目で返す', () => {
    const bad = parse(Q, { kind: 'toString', answer: 'a' });
    expect(bad).toMatchObject({ ok: false, issues: [{ path: 'kind' }] });
    expect(parse(Q, { kind: '__proto__' }).ok).toBe(false);
    expect(parse(Q, { answer: 'a' }).ok).toBe(false);
    expect(parse(Q, null)).toMatchObject({ ok: false, issues: [{ path: '(root)' }] });
    expect(parse(Q, { kind: 'multiple', answer: [] })).toMatchObject({ ok: false, issues: [{ path: 'answer' }] });
    expect(parse(v.array(Q), [{ kind: 'single', answer: 1 }])).toMatchObject({ ok: false, issues: [{ path: '[0].answer' }] });
  });
});

describe('validateInput: date', () => {
  it('実在する YYYY-MM-DD だけ通す(閏年を含む)。min / max', () => {
    expect(parse(v.date(), '2028-02-29')).toEqual({ ok: true, value: '2028-02-29' });
    for (const bad of ['2026-02-29', '2026-02-30', '2026-13-01', '2026-1-01', '2026-11-01T00:00', 20261101, '']) expect(parse(v.date(), bad).ok).toBe(false);
    expect(parse(v.date({ min: '2026-11-01' }), '2026-10-31').ok).toBe(false);
    expect(parse(v.date({ max: '2026-11-01' }), '2026-11-01').ok).toBe(true);
    expect(parse(v.object({ d: v.date().optional() }), {})).toEqual({ ok: true, value: {} });
  });
});
