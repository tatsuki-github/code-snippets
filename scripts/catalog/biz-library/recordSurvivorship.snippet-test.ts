import { describe, expect, it } from 'vitest';
import { mergeDuplicates, type SourceRecord } from './recordSurvivorship';

const r = (id: string, source: string, updatedAt: string, data: Record<string, unknown>): SourceRecord => ({ id, source, updatedAt, data });
const a = r('a', 'crm', '2026-03-01', { name: '山田 太郎', phone: '', city: '千代田区', tag: 'x' });
const b = r('b', 'ec', '2026-04-10', { name: '山田太郎', phone: '03-1234-5678', city: '千代田区神田', tag: 'x' });
const c = r('c', 'app', '2026-02-01', { name: '山田太郎', phone: '090-0000-0000', city: '千代田区', tag: 'y' });

describe('recordSurvivorship', () => {
  it('既定は最新。空の値は採らず、最新が空なら次に新しい非空', () => {
    const m = mergeDuplicates([a, b]);
    expect(m.data).toEqual({ name: '山田太郎', phone: '03-1234-5678', city: '千代田区神田', tag: 'x' });
    expect(m.picked.name).toBe('b');
    expect(mergeDuplicates([{ ...b, data: { ...b.data, phone: '  ' } }, a]).data.phone).toBeUndefined(); // 全部空なら項目なし
  });
  it('longest / firstNonEmpty / ソース優先 / mostFrequent', () => {
    const m = mergeDuplicates([a, b, c], { city: 'longest', phone: 'firstNonEmpty', name: { priority: ['crm', 'ec'] }, tag: 'mostFrequent' });
    expect(m.data.city).toBe('千代田区神田');
    expect(m.data.phone).toBe('03-1234-5678'); // 入力順で最初の非空（a は空なので b）
    expect(m.data.name).toBe('山田 太郎'); // crm が最優先
    expect(m.data.tag).toBe('x'); // x が 2 件、y が 1 件
  });
  it('最頻が同数なら新しい方。優先に載っていないソースは最後', () => {
    expect(mergeDuplicates([a, c], { tag: 'mostFrequent' }).data.tag).toBe('x'); // a(03-01) が c(02-01) より新しい
    expect(mergeDuplicates([b, c], { name: { priority: ['crm'] } }).data.name).toBe('山田太郎'); // どちらも優先外 → 先頭の候補
  });
  it('食い違いは conflicts に候補を残す（同じ値・空は含めない）', () => {
    const m = mergeDuplicates([a, b, c]);
    expect(m.conflicts.name).toEqual(['山田太郎', '山田 太郎']);
    expect(m.conflicts.phone).toEqual(['03-1234-5678', '090-0000-0000']);
    expect(m.conflicts.tag).toEqual(['x', 'y']);
    expect(Object.keys(mergeDuplicates([b, { ...b, id: 'b2' }]).conflicts)).toEqual([]);
  });
  it('更新日時が同じなら id の小さい方が決定的に勝つ（並び順に依らない）', () => {
    const x = r('x', 's', '2026-01-01', { v: 1 }), y = r('y', 's', '2026-01-01', { v: 2 });
    expect(mergeDuplicates([x, y]).data.v).toBe(1);
    expect(mergeDuplicates([y, x]).data.v).toBe(1);
  });
  it('入れ子の値も JSON で比較する。空のレコード配列は例外', () => {
    expect(Object.keys(mergeDuplicates([r('p', 's', '2026-01-01', { o: { k: 1 } }), r('q', 's', '2026-01-02', { o: { k: 1 } })]).conflicts)).toEqual([]);
    expect(() => mergeDuplicates([])).toThrow();
  });
  it('数値の 0 と false は空ではない', () => {
    const m = mergeDuplicates([r('p', 's', '2026-01-02', { n: 0, f: false }), r('q', 's', '2026-01-01', { n: 5, f: true })]);
    expect(m.data).toEqual({ n: 0, f: false });
  });
});
