import { beforeEach, describe, expect, it, vi } from 'vitest';
import { z } from 'zod';

// Next.js の実行環境なしで動かすため、next/cache と next/navigation を偽物にする
class RedirectSignal extends Error {
  digest: string;
  constructor(readonly url: string) {
    super('NEXT_REDIRECT');
    this.digest = `NEXT_REDIRECT;replace;${url};307;`;
  }
}
vi.mock('next/cache', () => ({ revalidatePath: vi.fn() }));
vi.mock('next/navigation', () => ({
  redirect: vi.fn((url: string) => {
    throw new RedirectSignal(url);
  }),
  unstable_rethrow: vi.fn((e: unknown) => {
    if (typeof (e as { digest?: unknown })?.digest === 'string' && (e as { digest: string }).digest.startsWith('NEXT_')) throw e;
  }),
}));

const { revalidatePath } = await import('next/cache');
const { redirect } = await import('next/navigation');
const { ActionError, SUBMISSION_ID_FIELD, createFormAction, createMemoryDedupe, formDataToObject, initialFormState } = await import('./serverAction');

const schema = z.object({
  name: z.string({ error: '必須' }).min(1),
  email: z.email({ error: 'メール形式' }),
  tags: z.array(z.string()).default([]),
  note: z.string().optional(),
});
const fd = (entries: [string, string | File][]) => {
  const f = new FormData();
  for (const [k, v] of entries) f.append(k, v);
  return f;
};
const valid = () => fd([['name', '山田'], ['email', 'a@example.com'], ['password', 'secret']]);

beforeEach(() => vi.clearAllMocks());

describe('formDataToObject', () => {
  it('同名キーは配列、空文字は undefined、未選択のファイルと内部キーは捨てる', () => {
    const f = fd([['a', '1'], ['a', '2'], ['b', ''], ['$ACTION_ID_x', 'y'], [SUBMISSION_ID_FIELD, 'id'], ['file', new File([], '')], ['one', 'x']]);
    expect(formDataToObject(f, { arrayKeys: ['one'] })).toEqual({ a: ['1', '2'], b: undefined, file: undefined, one: ['x'] });
    expect(formDataToObject(fd([['b', '']]), { emptyAsUndefined: false })).toEqual({ b: '' });
  });
  it('選ばれたファイルは File のまま渡す', () => {
    const out = formDataToObject(fd([['file', new File(['abc'], 'a.txt', { type: 'text/plain' })]]));
    expect(out.file).toBeInstanceOf(File);
  });
});

describe('createFormAction', () => {
  it('検証エラーは項目ごとの文言と書き戻し値を返す（omitValues は返さない・handler は呼ばない）', async () => {
    const handler = vi.fn();
    const action = createFormAction({ schema, handler, omitValues: ['password'] });
    const state = await action(initialFormState, fd([['name', ''], ['email', 'bad'], ['password', 'secret']]));
    expect(state.ok).toBe(false);
    expect(state.fieldErrors.name).toEqual(['必須']);
    expect(state.fieldErrors.email).toEqual(['メール形式']);
    expect(state.message).toBe('入力内容を確認してください。');
    expect(state.values).toEqual({ name: '', email: 'bad' });
    expect(handler).not.toHaveBeenCalled();
  });

  it('成功時は handler に検証後の値と ctx を渡し、revalidatePath を重複なく呼ぶ', async () => {
    const handler = vi.fn(async () => ({ message: '保存しました', revalidate: ['/items', '/items/1'] }));
    const action = createFormAction({ schema, handler, authorize: () => ({ userId: 'u1' }), revalidate: ['/items'] });
    const state = await action(initialFormState, valid());
    expect(state).toEqual({ ok: true, fieldErrors: {}, message: '保存しました', values: {} });
    expect(handler).toHaveBeenCalledWith({ name: '山田', email: 'a@example.com', tags: [] }, { userId: 'u1' });
    expect(vi.mocked(revalidatePath).mock.calls.map((c) => c[0])).toEqual(['/items', '/items/1']);
  });

  it('redirectTo があれば try の外で redirect を呼ぶ（Next.js の例外が外へ出る）', async () => {
    const action = createFormAction({ schema, handler: () => ({ redirectTo: '/done' }) });
    await expect(action(initialFormState, valid())).rejects.toBeInstanceOf(RedirectSignal);
    expect(redirect).toHaveBeenCalledWith('/done');
  });

  it('handler の中の redirect() も握りつぶさない', async () => {
    const action = createFormAction({ schema, handler: () => redirect('/inside') });
    await expect(action(initialFormState, valid())).rejects.toMatchObject({ url: '/inside' });
  });

  it('外部 URL への redirectTo は拒む', async () => {
    const action = createFormAction({ schema, handler: () => ({ redirectTo: '//evil.example' }) });
    await expect(action(initialFormState, valid())).rejects.toThrow(/サイト内のパス/);
    expect(redirect).not.toHaveBeenCalled();
  });

  it('authorize の ActionError は文言をそのまま返し、検証も handler も行わない', async () => {
    const handler = vi.fn();
    const action = createFormAction({ schema, handler, authorize: () => { throw new ActionError('ログインしてください'); } });
    const state = await action(initialFormState, fd([['name', '']]));
    expect(state).toMatchObject({ ok: false, message: 'ログインしてください', fieldErrors: {} });
    expect(handler).not.toHaveBeenCalled();
  });

  it('想定外の例外は中身を見せず一般的な文言を返し、onError に渡す', async () => {
    const onError = vi.fn();
    const action = createFormAction({ schema, onError, handler: () => { throw new Error('DB password=xxx'); } });
    const state = await action(initialFormState, valid());
    expect(state.ok).toBe(false);
    expect(state.message).not.toContain('password');
    expect(onError).toHaveBeenCalledOnce();
  });

  it('同じ submissionId の 2 回目は二重送信として handler を呼ばない', async () => {
    const handler = vi.fn();
    const action = createFormAction({ schema, handler, dedupe: createMemoryDedupe() });
    const form = () => { const f = valid(); f.set(SUBMISSION_ID_FIELD, 'sub-1'); return f; };
    expect((await action(initialFormState, form())).ok).toBe(true);
    const second = await action(initialFormState, form());
    expect(second).toMatchObject({ ok: false, message: '同じ内容はすでに送信されています。' });
    expect(handler).toHaveBeenCalledTimes(1);
  });

  it('検証エラーや本処理の失敗では id を記録しない（直して再送信できる）', async () => {
    let fail = true;
    const action = createFormAction({ schema, dedupe: createMemoryDedupe(), onError: () => {}, handler: () => { if (fail) throw new Error('一時的'); } });
    const bad = fd([['name', ''], [SUBMISSION_ID_FIELD, 'sub-2']]);
    expect((await action(initialFormState, bad)).ok).toBe(false);
    const good = () => { const f = valid(); f.set(SUBMISSION_ID_FIELD, 'sub-2'); return f; };
    expect((await action(initialFormState, good())).message).toMatch(/エラーが発生/);
    fail = false;
    expect((await action(initialFormState, good())).ok).toBe(true);
  });

  it('createMemoryDedupe は ttl を過ぎた id を忘れる', () => {
    let t = 0;
    const d = createMemoryDedupe(1000, () => t);
    expect(d.seen('a')).toBe(false);
    expect(d.seen('a')).toBe(true);
    t = 1000;
    expect(d.seen('a')).toBe(false);
  });
});
