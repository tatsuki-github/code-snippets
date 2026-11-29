import { describe, expect, it } from 'vitest';
import { planWhatsAppAiReply } from './whatsappAiReplyWindow';

const NOW = 10 * 86_400_000;
const chat = (o: Partial<Parameters<typeof planWhatsAppAiReply>[0]> = {}) => ({ lastInboundAt: NOW - 3_600_000, optedOut: false, templateOptIn: false, ...o });

describe('planWhatsAppAiReply（WhatsApp の 24 時間ルールで、AI が返信してよい形式を決める）', () => {
  it('最後の受信から 24 時間以内なら自由文で返信できる（24 時間ちょうどは窓の外）', () => {
    expect(planWhatsAppAiReply(chat(), NOW)).toEqual({ kind: 'free-form' });
    expect(planWhatsAppAiReply(chat({ lastInboundAt: NOW - 86_399_999 }), NOW)).toEqual({ kind: 'free-form' });
    expect(planWhatsAppAiReply(chat({ lastInboundAt: NOW - 86_400_000 }), NOW)).toEqual({ kind: 'hold', reason: 'closed-window' });
  });
  it('窓が閉じていて、テンプレートの送信に同意があり、承認済みのテンプレート名があればテンプレートで送る', () => {
    const old = { lastInboundAt: NOW - 2 * 86_400_000, templateOptIn: true, template: 'order_followup_1' };
    expect(planWhatsAppAiReply(chat(old), NOW)).toEqual({ kind: 'template', name: 'order_followup_1' });
    expect(planWhatsAppAiReply(chat({ ...old, lastInboundAt: null }), NOW)).toEqual({ kind: 'template', name: 'order_followup_1' }); // 一度も受信していない
  });
  it('窓が閉じていて、同意がない・テンプレートがない・名前が不正なら保留（hold）', () => {
    const old = { lastInboundAt: NOW - 2 * 86_400_000 };
    expect(planWhatsAppAiReply(chat(old), NOW)).toEqual({ kind: 'hold', reason: 'closed-window' });
    expect(planWhatsAppAiReply(chat({ ...old, templateOptIn: true }), NOW)).toEqual({ kind: 'hold', reason: 'closed-window' });
    for (const template of ['Bad-Name', 'has space', '', 'x'.repeat(121), 'ＵＰＰＥＲ']) expect(planWhatsAppAiReply(chat({ ...old, templateOptIn: true, template }), NOW), template).toEqual({ kind: 'hold', reason: 'closed-window' });
  });
  it('配信停止（opted out）は、窓が開いていてもテンプレートの同意があっても何も送らない', () => {
    expect(planWhatsAppAiReply(chat({ optedOut: true }), NOW)).toEqual({ kind: 'hold', reason: 'opted-out' });
    expect(planWhatsAppAiReply(chat({ optedOut: true, lastInboundAt: null, templateOptIn: true, template: 'ok_name' }), NOW)).toEqual({ kind: 'hold', reason: 'opted-out' });
  });
  it('時刻が不正（現在より未来の受信・負・非整数）、真偽値でないフラグは TypeError', () => {
    expect(() => planWhatsAppAiReply(chat({ lastInboundAt: NOW + 1 }), NOW)).toThrow(TypeError);
    expect(() => planWhatsAppAiReply(chat({ lastInboundAt: -1 }), NOW)).toThrow(TypeError);
    expect(() => planWhatsAppAiReply(chat({ lastInboundAt: 1.5 }), NOW)).toThrow(TypeError);
    expect(() => planWhatsAppAiReply(chat(), -1)).toThrow(TypeError);
    expect(() => planWhatsAppAiReply(chat({ optedOut: 'no' as never }), NOW)).toThrow(TypeError);
    expect(() => planWhatsAppAiReply(chat({ templateOptIn: 1 as never }), NOW)).toThrow(TypeError);
  });
});
