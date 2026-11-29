import { describe, expect, it } from 'vitest';
import { buildHandoffEvidence } from './handoffEvidencePacket';

const transcript = [
  { id: 't1', role: 'user' as const, text: '注文が届きません。連絡先は taro@example.com です' },
  { id: 't2', role: 'assistant' as const, text: '再送の手続きをしました' },
];

describe('handoffEvidencePacket', () => {
  it('会話の中に実際にある発言の引用だけを、種類（問題・試したこと・要望）つきで引き継ぎ資料にする', () => {
    expect(buildHandoffEvidence(transcript, [{ turnId: 't1', kind: 'problem', quote: '注文が届きません' }, { turnId: 't2', kind: 'attempt', quote: '再送の手続き' }])).toEqual([
      { turnId: 't1', kind: 'problem', quote: '注文が届きません' }, { turnId: 't2', kind: 'attempt', quote: '再送の手続き' },
    ]);
  });
  it('引用に含まれる個人情報（メールなど）は伏せてから引き継ぐ', () => {
    expect(buildHandoffEvidence(transcript, [{ turnId: 't1', kind: 'request', quote: '連絡先は taro@example.com' }])[0]!.quote).toBe('連絡先は [EMAIL_1]');
  });
  it('会話に無い引用（モデルの作り話）・別の発言の引用・存在しない発言 ID は拒否する', () => {
    expect(() => buildHandoffEvidence(transcript, [{ turnId: 't1', kind: 'problem', quote: '返金してください' }])).toThrow('Unsupported handoff quote');
    expect(() => buildHandoffEvidence(transcript, [{ turnId: 't1', kind: 'attempt', quote: '再送の手続き' }])).toThrow('Unsupported handoff quote');
    expect(() => buildHandoffEvidence(transcript, [{ turnId: 't9', kind: 'problem', quote: 'x' }])).toThrow('Unsupported handoff quote');
  });
  it('「要望」は利用者の発言からだけ取れる（アシスタントの発言を利用者の要望にしない）', () => {
    expect(() => buildHandoffEvidence(transcript, [{ turnId: 't2', kind: 'request', quote: '再送の手続き' }])).toThrow('Unsupported handoff quote');
  });
  it('空の引用・長すぎる引用・未知の種類は拒否する', () => {
    const long = { id: 'L', role: 'user' as const, text: 'あ'.repeat(500) };
    expect(() => buildHandoffEvidence([long], [{ turnId: 'L', kind: 'problem', quote: 'あ'.repeat(401) }])).toThrow(TypeError);
    expect(() => buildHandoffEvidence(transcript, [{ turnId: 't1', kind: 'problem', quote: '  ' }])).toThrow(TypeError);
    expect(() => buildHandoffEvidence(transcript, [{ turnId: 't1', kind: 'opinion' as never, quote: '注文' }])).toThrow(TypeError);
  });
  it('発言 ID の重複・13 件以上の引用は拒否する', () => {
    expect(() => buildHandoffEvidence([transcript[0]!, transcript[0]!], [])).toThrow('Invalid handoff transcript');
    expect(() => buildHandoffEvidence(transcript, Array(13).fill({ turnId: 't1', kind: 'problem', quote: '注文' }))).toThrow('Invalid handoff transcript');
    expect(buildHandoffEvidence(transcript, [])).toEqual([]);
  });
});
