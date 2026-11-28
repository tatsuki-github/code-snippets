/**
 * 使用例: 問い合わせフォーム。実際は 2 つのファイルに分ける。
 *
 * ── app/contact/actions.ts（先頭に 'use server'。async 関数だけを export する）──
 *   'use server';
 *   import { contactAction } from './contact-action';   // ↓ の「サーバー側」部分を置いたモジュール
 *   export async function submitContact(prev: FormState, formData: FormData) { return contactAction(prev, formData); }
 *
 * ── app/contact/ContactForm.tsx（先頭に 'use client'）──
 *   ↓ の「クライアント側」部分。page.tsx（Server Component）から <ContactForm action={submitContact} /> で渡す。
 */
import { useActionState, useEffect, useState } from 'react';
import { useFormStatus } from 'react-dom';
import { z } from 'zod';
import { ActionError, SUBMISSION_ID_FIELD, createFormAction, createMemoryDedupe, initialFormState, type FormState } from './serverAction';

// ───────── サーバー側 ─────────

const contactSchema = z.object({
  name: z.string({ error: 'お名前を入力してください' }).trim().min(1, 'お名前を入力してください').max(100),
  email: z.email({ error: 'メールアドレスの形式が正しくありません' }),
  topics: z.array(z.enum(['estimate', 'support', 'other'])).min(1, '1 つ以上選んでください'),
  body: z.string({ error: '内容を入力してください' }).min(10, '10 文字以上で入力してください').max(4000),
});

/** 例: セッションの取得（Auth.js の auth() など）に置き換える。 */
async function getSession(): Promise<{ userId: string } | null> {
  return { userId: 'u_123' };
}

export const contactAction = createFormAction({
  schema: contactSchema,
  formData: { arrayKeys: ['topics'] },
  authorize: async () => {
    const session = await getSession();
    if (!session) throw new ActionError('ログインしてから送信してください。');
    return session;
  },
  dedupe: createMemoryDedupe(),
  handler: async (data, session) => {
    // await db.insert(inquiries).values({ ...data, userId: session.userId });
    void data;
    void session;
    return { revalidate: ['/contact/history'], redirectTo: '/contact/thanks' };
  },
});

// ───────── クライアント側 ─────────

function SubmitButton() {
  // useFormStatus は <form> の子コンポーネントの中で呼ぶ（同じコンポーネントでは pending にならない）
  const { pending } = useFormStatus();
  return (
    <button type="submit" disabled={pending} aria-busy={pending}>
      {pending ? '送信中…' : '送信する'}
    </button>
  );
}

function FieldError({ id, errors }: { id: string; errors?: string[] }) {
  if (!errors?.length) return null;
  return (
    <p id={id} role="alert" className="text-sm text-red-600">
      {errors.join(' ')}
    </p>
  );
}

export function ContactForm({ action }: { action: (prev: FormState, formData: FormData) => Promise<FormState> }) {
  const [state, formAction, pending] = useActionState(action, initialFormState);
  // 送信 1 回ごとの id。描画のたびに作るとハイドレーションで食い違うので、マウント後と結果が返るたびに作り直す
  // （JavaScript が動く前の送信は id が空になり、サーバーは二重送信の判定を飛ばす）
  const [submissionId, setSubmissionId] = useState('');
  useEffect(() => setSubmissionId(crypto.randomUUID()), [state]);
  const value = (k: string) => (typeof state.values[k] === 'string' ? (state.values[k] as string) : undefined);
  const topics = ([] as string[]).concat(state.values.topics ?? []);

  return (
    <form action={formAction} noValidate>
      <input type="hidden" name={SUBMISSION_ID_FIELD} value={submissionId} />
      {state.message && <p role={state.ok ? 'status' : 'alert'}>{state.message}</p>}

      <label>
        お名前
        <input name="name" defaultValue={value('name')} aria-invalid={!!state.fieldErrors.name} aria-describedby="name-error" />
      </label>
      <FieldError id="name-error" errors={state.fieldErrors.name} />

      <label>
        メールアドレス
        <input name="email" type="email" defaultValue={value('email')} aria-invalid={!!state.fieldErrors.email} aria-describedby="email-error" />
      </label>
      <FieldError id="email-error" errors={state.fieldErrors.email} />

      <fieldset aria-describedby="topics-error">
        <legend>種類</legend>
        {(['estimate', 'support', 'other'] as const).map((t) => (
          <label key={t}>
            <input type="checkbox" name="topics" value={t} defaultChecked={topics.includes(t)} /> {t}
          </label>
        ))}
      </fieldset>
      <FieldError id="topics-error" errors={state.fieldErrors.topics} />

      <label>
        内容
        <textarea name="body" defaultValue={value('body')} aria-invalid={!!state.fieldErrors.body} aria-describedby="body-error" />
      </label>
      <FieldError id="body-error" errors={state.fieldErrors.body} />

      <SubmitButton />
      {pending && <span className="sr-only">送信しています</span>}
    </form>
  );
}
