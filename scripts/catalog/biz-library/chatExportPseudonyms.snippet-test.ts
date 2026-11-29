import { describe, expect, it } from 'vitest';
import { pseudonymizeChatExport } from './chatExportPseudonyms';

const row = (participant: string, text: string, role: 'user' | 'assistant' = 'user', tenant = 't1') => ({ tenant, participant, role, text });

describe('chatExportPseudonyms', () => {
  it('参加者の ID を、元に戻せない別名に置き換える。同じ参加者は同じ別名、別の参加者は別の別名', async () => {
    const r = await pseudonymizeChatExport([row('alice', 'a'), row('bob', 'b'), row('alice', 'c')], 't1', 'export-key-1');
    expect(r[0]!.participant).toBe(r[2]!.participant);
    expect(r[0]!.participant).not.toBe(r[1]!.participant);
    expect(JSON.stringify(r)).not.toContain('alice');
  });
  it('別名は、書き出しの鍵が違えば別の値になり、同じ鍵なら再現できる（別々の書き出しを突き合わせられない）', async () => {
    const a = await pseudonymizeChatExport([row('alice', 'x')], 't1', 'key-A');
    const a2 = await pseudonymizeChatExport([row('alice', 'x')], 't1', 'key-A');
    const b = await pseudonymizeChatExport([row('alice', 'x')], 't1', 'key-B');
    expect(a[0]!.participant).toBe(a2[0]!.participant);
    expect(a[0]!.participant).not.toBe(b[0]!.participant);
  });
  it('本文の個人情報（メール・電話番号）は伏せる。役割は残す', async () => {
    const r = await pseudonymizeChatExport([row('alice', '連絡は taro@example.com か 090-1234-5678', 'assistant')], 't1', 'k');
    expect(r[0]).toMatchObject({ role: 'assistant', text: '連絡は [EMAIL_1] か [PHONE_1]' });
  });
  it('別のテナントの行は含めない', async () => {
    const r = await pseudonymizeChatExport([row('alice', 'mine'), row('zed', 'theirs', 'user', 't2')], 't1', 'k');
    expect(r).toHaveLength(1);
  });
  it('不正な設定（テナント・鍵なし、10,001 行以上）や不正な行（役割・長すぎる本文）は拒否する', async () => {
    await expect(pseudonymizeChatExport([], '', 'k')).rejects.toThrow('Invalid chat export configuration');
    await expect(pseudonymizeChatExport([], 't1', '')).rejects.toThrow(TypeError);
    await expect(pseudonymizeChatExport(Array(10_001).fill(row('a', 'x')), 't1', 'k')).rejects.toThrow(TypeError);
    await expect(pseudonymizeChatExport([row('a', 'x', 'system' as never)], 't1', 'k')).rejects.toThrow('Invalid chat export row');
    await expect(pseudonymizeChatExport([row('a', 'x'.repeat(16_001))], 't1', 'k')).rejects.toThrow(TypeError);
    await expect(pseudonymizeChatExport([row('', 'x')], 't1', 'k')).rejects.toThrow(TypeError);
  });
});
