import { describe, expect, it } from 'vitest';
import { answerBotWorkflowStatus } from './botWorkflowStatusReply';

const msg = (text: string, over = {}) => ({ text, workspace: 'w1', actor: 'u1', bot: false, ...over });
const row = { id: 'run-1', workspace: 'w1', owner: 'u1', phase: 'running' as const };
const lookup = async (id: string) => (id === 'run-1' ? row : null);

describe('botWorkflowStatusReply', () => {
  it('自分の実行の状態を返す（大文字小文字・前後の空白は許容）', async () => {
    expect(await answerBotWorkflowStatus(msg('status run-1'), lookup)).toBe('run-1: running');
    expect(await answerBotWorkflowStatus(msg('  STATUS\trun-1 '), lookup)).toBe('run-1: running');
  });
  it('ボット自身の発言には返さない（ボット同士のループ防止）', async () => {
    expect(await answerBotWorkflowStatus(msg('status run-1', { bot: true }), lookup)).toBeNull();
  });
  it('書式が違えば使い方を返し、検索はしない', async () => {
    let called = 0;
    const r = await answerBotWorkflowStatus(msg('status run-1 extra'), async () => (called++, row));
    expect(r).toContain('使い方');
    expect(called).toBe(0);
  });
  it('存在しない・他人の・別ワークスペースの実行は同じ文面で隠す', async () => {
    const hidden = 'この実行は参照できません。';
    expect(await answerBotWorkflowStatus(msg('status nope'), lookup)).toBe(hidden);
    expect(await answerBotWorkflowStatus(msg('status run-1', { actor: 'u2' }), lookup)).toBe(hidden);
    expect(await answerBotWorkflowStatus(msg('status run-1', { workspace: 'w2' }), lookup)).toBe(hidden);
  });
  it('保存値が壊れていれば例外、長すぎる入力も拒否する', async () => {
    await expect(answerBotWorkflowStatus(msg('status run-1'), async () => ({ ...row, phase: 'weird' as never }))).rejects.toThrow(TypeError);
    await expect(answerBotWorkflowStatus(msg('x'.repeat(2001)), lookup)).rejects.toThrow(TypeError);
  });
});
