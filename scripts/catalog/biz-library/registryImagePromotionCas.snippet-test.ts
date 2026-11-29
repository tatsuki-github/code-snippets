import { describe, expect, it } from 'vitest';
import { planImagePromotion } from './registryImagePromotionCas';

const d = (c: string) => 'sha256:' + c.repeat(64);
const req = (over = {}) => ({ expected: d('a'), current: d('a'), candidate: d('b'), verified: d('b'), target: 'prod', ...over });

describe('registryImagePromotionCas', () => {
  it('検証済みの候補を、現在の指し先が期待どおりなら、比較つきの更新（CAS）として計画する', () => {
    expect(planImagePromotion(req())).toEqual({ status: 'ready', target: 'prod', compare: d('a'), digest: d('b') });
  });
  it('初回の公開（現在も期待も無し）も ready', () => {
    expect(planImagePromotion(req({ expected: null, current: null }))).toMatchObject({ status: 'ready', compare: null });
  });
  it('検証したものと違うダイジェストは unverified（他の判定より先）', () => {
    expect(planImagePromotion(req({ verified: d('c'), current: d('b') }))).toEqual({ status: 'unverified' });
  });
  it('すでに候補が公開済みなら already_promoted。別の誰かが先に更新していたら conflict', () => {
    expect(planImagePromotion(req({ current: d('b') }))).toEqual({ status: 'already_promoted' });
    expect(planImagePromotion(req({ current: d('c') }))).toEqual({ status: 'conflict' });
    expect(planImagePromotion(req({ expected: null, current: d('c') }))).toEqual({ status: 'conflict' });
  });
  it('不正なダイジェスト・タグ名は拒否する', () => {
    expect(() => planImagePromotion(req({ candidate: 'latest' }))).toThrow('Invalid image promotion');
    expect(() => planImagePromotion(req({ current: 'x' }))).toThrow('Invalid image promotion');
    for (const target of ['', '-x', 'a b', 'a/b', 'x'.repeat(129)]) expect(() => planImagePromotion(req({ target })), target).toThrow();
  });
});
