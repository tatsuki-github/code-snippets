import { describe, expect, it } from 'vitest';
import { generateRecoveryCodes, normalizeCode, recoveryCodesText, remainingCodes, useRecoveryCode } from './recoveryCodes';

describe('recoveryCodes', () => {
  it('12 文字（4-4-4）・重複なし・読み間違えやすい文字を含まない', async () => {
    const { plain, state } = await generateRecoveryCodes(10, 1000);
    expect(plain).toHaveLength(10);
    expect(new Set(plain).size).toBe(10);
    for (const c of plain) expect(c).toMatch(/^[0-9A-HJKMNP-TV-Z]{4}-[0-9A-HJKMNP-TV-Z]{4}-[0-9A-HJKMNP-TV-Z]{4}$/);
    expect(state).toMatchObject({ version: 1, createdAt: 1000 });
    // 保存する形にコードそのものは入らない
    const saved = JSON.stringify(state);
    for (const c of plain) expect(saved).not.toContain(c.replace(/-/g, ''));
    expect(new Set(state.codes.map((c) => c.salt)).size).toBe(10);
  });
  it('使うと残りが減り、同じコードは二度と使えない', async () => {
    const { plain, state } = await generateRecoveryCodes(4);
    const r1 = await useRecoveryCode(state, plain[2]!, 5000);
    expect(r1).toMatchObject({ ok: true, remaining: 3, lowWarning: false });
    if (!r1.ok) throw new Error();
    expect(r1.state.codes[2]!.usedAt).toBe(5000);
    expect(state.codes[2]!.usedAt).toBeNull(); // 元の state は変えない
    expect(await useRecoveryCode(r1.state, plain[2]!)).toMatchObject({ ok: false, reason: 'already_used' });
    const r2 = await useRecoveryCode(r1.state, plain[0]!);
    expect(r2).toMatchObject({ ok: true, remaining: 2, lowWarning: true });
  });
  it('入力の揺れを吸収する（小文字・空白・ハイフン無し・O と 0・I / L と 1・全角）', async () => {
    const { plain, state } = await generateRecoveryCodes(4);
    const c = plain[0]!;
    const variants = [
      c.toLowerCase(),
      c.replace(/-/g, ''),
      c.replace(/-/g, ' '),
      ` ${c} `,
      c.replace(/0/g, 'O').replace(/1/g, 'l'),
      c.replace(/[A-Z0-9]/g, (x) => String.fromCharCode(x.charCodeAt(0) + 0xfee0)),
    ];
    for (const v of variants) expect((await useRecoveryCode(state, v)).ok, v).toBe(true);
  });
  it('違うコード・形の違う入力', async () => {
    const { state } = await generateRecoveryCodes(4);
    expect(await useRecoveryCode(state, 'ABCD-EFGH-JKMN')).toMatchObject({ ok: false, reason: 'no_match' });
    expect(await useRecoveryCode(state, '123456')).toMatchObject({ ok: false, reason: 'format' });
    expect(await useRecoveryCode(state, 'ABCD-EFGH-JKMU')).toMatchObject({ ok: false, reason: 'format' }); // U は使わない文字
    expect(normalizeCode('abcd efgh jkmn')).toBe('ABCDEFGHJKMN');
  });
  it('作り直すと古いコードは使えない', async () => {
    const a = await generateRecoveryCodes(4);
    const b = await generateRecoveryCodes(4);
    expect(await useRecoveryCode(b.state, a.plain[0]!)).toMatchObject({ ok: false, reason: 'no_match' });
    expect(remainingCodes(b.state)).toBe(4);
  });
  it('数の範囲・ダウンロード用の文書', async () => {
    await expect(generateRecoveryCodes(3)).rejects.toThrow();
    await expect(generateRecoveryCodes(21)).rejects.toThrow();
    const t = recoveryCodesText(['AAAA-BBBB-CCCC', 'DDDD-EEEE-FFFF'], 'Example', new Date('2026-04-01T00:00:00Z'));
    expect(t.split('\n').slice(0, 4)).toEqual(['Example のリカバリーコード（2026-04-01 発行）', '', ' 1. AAAA-BBBB-CCCC', ' 2. DDDD-EEEE-FFFF']);
  });
});
