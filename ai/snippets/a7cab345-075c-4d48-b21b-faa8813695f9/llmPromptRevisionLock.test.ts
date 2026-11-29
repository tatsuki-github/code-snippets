import { describe, expect, it } from 'vitest';
import { lockLlmPromptRevision } from './llmPromptRevisionLock';

const bundle = { name: 'support', revision: 'r1', instructions: 'あなたは丁寧なサポート担当です。', model: 'model-a', tools: { search: { description: '検索', required: ['q'] } } };

describe('lockLlmPromptRevision（公開済みの版の中身を書き換えさせない）', () => {
  it('初めての版: reused: false で、キー（名前と版）と内容の digest を返す', () => {
    const r = lockLlmPromptRevision(bundle, new Map());
    expect(r.reused).toBe(false);
    expect(r.key).toBe(JSON.stringify(['support', 'r1']));
    expect(r.digest).toMatch(/^[a-z0-9:+/=_-]{8,}$/i);
  });
  it('同じ内容の再送（公開の再実行）は reused: true で通る', () => {
    const first = lockLlmPromptRevision(bundle, new Map());
    expect(lockLlmPromptRevision(bundle, new Map([[first.key, first.digest]]))).toEqual({ ...first, reused: true });
  });
  it('同じ版の名前で、指示・モデル・ツールのどれかが違えば TypeError（公開済みの版の上書きを防ぐ）', () => {
    const first = lockLlmPromptRevision(bundle, new Map());
    const published = new Map([[first.key, first.digest]]);
    expect(() => lockLlmPromptRevision({ ...bundle, instructions: 'こっそり変更' }, published)).toThrow(TypeError);
    expect(() => lockLlmPromptRevision({ ...bundle, model: 'model-b' }, published)).toThrow(TypeError);
    expect(() => lockLlmPromptRevision({ ...bundle, tools: { search: { description: '別の説明' } } }, published)).toThrow(TypeError);
  });
  it('版の名前が違えば別の版として扱う。ツール定義のキーの並び順が違っても同じ内容', () => {
    const first = lockLlmPromptRevision(bundle, new Map());
    expect(lockLlmPromptRevision({ ...bundle, revision: 'r2', instructions: '変えた' }, new Map([[first.key, first.digest]])).reused).toBe(false);
    const reordered = { ...bundle, tools: { search: { required: ['q'], description: '検索' } } };
    expect(lockLlmPromptRevision(reordered, new Map([[first.key, first.digest]])).reused).toBe(true);
  });
  it('名前・版・モデルの空や長すぎ、指示の空白だけや長すぎ、ツールが配列・null は TypeError', () => {
    for (const bad of [{ name: '' }, { revision: 'x'.repeat(121) }, { model: '' }, { instructions: '   ' }, { instructions: 'x'.repeat(40_001) }, { tools: [] as never }, { tools: null as never }]) {
      expect(() => lockLlmPromptRevision({ ...bundle, ...bad }, new Map()), JSON.stringify(bad).slice(0, 30)).toThrow(TypeError);
    }
    expect(lockLlmPromptRevision({ ...bundle, instructions: 'x'.repeat(40_000) }, new Map()).reused).toBe(false);
  });
});
