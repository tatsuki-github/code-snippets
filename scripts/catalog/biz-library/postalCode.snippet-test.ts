import { describe, expect, it } from 'vitest';
import { formatPostalCode, isValidPostalCode, lookupAddress, normalizePostalCode } from './postalCode';

const ok = (body: unknown) => async () => ({ ok: true, status: 200, json: async () => body });
const hit = { status: 200, message: null, results: [{ zipcode: '1000001', address1: '東京都', address2: '千代田区', address3: '千代田', kana1: 'ﾄｳｷｮｳﾄ', kana2: 'ﾁﾖﾀﾞｸ', kana3: 'ﾁﾖﾀﾞ' }] };

describe('postalCode', () => {
  it('〒・全角・ハイフン・空白を除いて 7 桁にそろえる', () => {
    expect(normalizePostalCode('〒１００－０００１')).toBe('1000001');
    expect(normalizePostalCode(' 100 0001 ')).toBe('1000001');
  });
  it('7 桁の数字だけを正しい郵便番号とし、000-0000 形式に整える', () => {
    expect(isValidPostalCode('100-0001')).toBe(true);
    expect(isValidPostalCode('100-001')).toBe(false);
    expect(isValidPostalCode('abc-defg')).toBe(false);
    expect(formatPostalCode('1000001')).toBe('100-0001');
    expect(() => formatPostalCode('123')).toThrow(RangeError);
  });
  it('住所検索: 結果を住所・かなの項目に写し、郵便番号は整形して返す', async () => {
    expect(await lookupAddress('100-0001', { fetchImpl: ok(hit) })).toEqual([
      { postalCode: '100-0001', prefecture: '東京都', city: '千代田区', town: '千代田', prefectureKana: 'ﾄｳｷｮｳﾄ', cityKana: 'ﾁﾖﾀﾞｸ', townKana: 'ﾁﾖﾀﾞ' },
    ]);
  });
  it('正規化した 7 桁をクエリに付けて、指定の接続先へ問い合わせる', async () => {
    let url = '';
    await lookupAddress('〒１００-０００１', { endpoint: 'https://zip.test/api', fetchImpl: async (u) => { url = u; return { ok: true, status: 200, json: async () => hit }; } });
    expect(url).toBe('https://zip.test/api?zipcode=1000001');
  });
  it('該当なし（results が null）は空配列', async () => {
    expect(await lookupAddress('0000000', { fetchImpl: ok({ status: 200, results: null }) })).toEqual([]);
  });
  it('HTTP エラー・API のエラー状態・不正な郵便番号は例外', async () => {
    await expect(lookupAddress('1000001', { fetchImpl: async () => ({ ok: false, status: 503, json: async () => ({}) }) })).rejects.toThrow('HTTP 503');
    await expect(lookupAddress('1000001', { fetchImpl: ok({ status: 400, message: 'bad' }) })).rejects.toThrow('bad');
    await expect(lookupAddress('12', { fetchImpl: ok(hit) })).rejects.toThrow(RangeError);
  });
  it('応答が来なければタイムアウトで中断する', async () => {
    const hang = (_u: string, init?: { signal?: AbortSignal }) => new Promise<never>((_, reject) => init?.signal?.addEventListener('abort', () => reject(new Error('aborted'))));
    await expect(lookupAddress('1000001', { fetchImpl: hang, timeoutMs: 20 })).rejects.toThrow('aborted');
  });
});
