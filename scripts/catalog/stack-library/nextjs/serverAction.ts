/**
 * useActionState 用の Server Action を作る土台（Next.js 16 App Router・zod 4）。
 * - FormData をオブジェクトに直し（同名キーは配列、空文字は undefined、空のファイルは捨てる）、zod で検証する。
 * - 状態の形は { ok, fieldErrors, message, values }。values は失敗時にフォームへ書き戻す入力値（React 19 は送信後にフォームを初期化するため）。
 * - 認可チェック（authorize）→ 検証 → 二重送信の判定（hidden の submissionId）→ 本処理 → revalidatePath → redirect の順に行う。本処理が失敗したら id を解放し、やり直せるようにする。
 * - 本処理の想定外の例外は利用者に中身を見せず、一般的な文言を返す（ログには残す）。ActionError だけは文言をそのまま返す。
 * - redirect / notFound などの Next.js の制御用の例外は unstable_rethrow で必ず投げ直す（try/catch で握りつぶさない）。
 *
 * 置き場所: lib/form-action.ts など、'use server' を付けない サーバー専用モジュール（プロジェクトでは先頭に import 'server-only' を足す）。
 * 'use server' のファイルからは async 関数しか export できないので、アクションは
 *   const run = createFormAction({...});
 *   export async function submitContact(prev: FormState, fd: FormData) { return run(prev, fd); }
 * のように async 関数で包んで export する。
 * 注意:
 * - Server Action は公開 HTTP エンドポイントと同じ。proxy のログイン保護に頼らず、authorize で毎回 認証・権限を確かめる。
 * - 本文サイズの上限は next.config の experimental.serverActions.bodySizeLimit（既定 1MB）。ファイルを受けるなら上げる。
 * - Origin と Host の照合（CSRF 対策）は Next.js が行う。リバースプロキシ越しなら serverActions.allowedOrigins を設定する。
 * - 二重送信の判定の既定（createMemoryDedupe）は 1 プロセス内だけで効く。複数インスタンス・サーバーレスでは Redis や DB の一意制約で実装する。
 */
import { revalidatePath } from 'next/cache';
import { redirect, unstable_rethrow } from 'next/navigation';
import { z } from 'zod';

/** useActionState に渡す状態。 */
export type FormState<Field extends string = string> = {
  ok: boolean;
  /** 項目ごとのエラー文言（zod の issue の message）。 */
  fieldErrors: Partial<Record<Field, string[]>>;
  /** フォーム全体への文言（成功・失敗の両方）。なければ null。 */
  message: string | null;
  /** 失敗時に defaultValue へ戻すための入力値（文字列だけ。omitValues の項目とファイルは含めない）。 */
  values: Partial<Record<Field, string | string[]>>;
};

export const initialFormState: FormState = { ok: false, fieldErrors: {}, message: null, values: {} };

/** 利用者にそのまま見せてよい失敗（権限なし・在庫切れなど）。message は画面に出る。 */
export class ActionError extends Error {
  constructor(message: string, readonly fieldErrors: Record<string, string[]> = {}) {
    super(message);
    this.name = 'ActionError';
  }
}

/** 二重送信の判定。seen は同じ id の 2 回目以降に true を返す。release は本処理が失敗したとき、やり直せるように id を忘れる。 */
export type Dedupe = { seen(id: string): Promise<boolean> | boolean; release?(id: string): Promise<void> | void };

/** 1 プロセス内だけの二重送信の判定（開発・単一インスタンス向け）。ttlMs を過ぎた id は忘れる。 */
export function createMemoryDedupe(ttlMs = 10 * 60_000, now: () => number = Date.now): Dedupe {
  const ids = new Map<string, number>();
  return {
    seen(id) {
      const t = now();
      for (const [k, exp] of ids) if (exp <= t) ids.delete(k);
      if (ids.has(id)) return true;
      ids.set(id, t + ttlMs);
      return false;
    },
    release(id) {
      ids.delete(id);
    },
  };
}

export const SUBMISSION_ID_FIELD = '_submissionId';

export type FormDataOptions = {
  /** 空文字を undefined にする（既定 true）。z.string().optional() が空欄で通るようにする。 */
  emptyAsUndefined?: boolean;
  /** 常に配列として扱うキー（チェックボックスなど。1 個だけ選ばれても配列になる）。 */
  arrayKeys?: readonly string[];
};

/**
 * FormData を検証前のオブジェクトにする。'$ACTION_' で始まる Next.js の内部キーと SUBMISSION_ID_FIELD は除く。
 * 同名のキーが複数あれば配列、ファイルは File のまま（大きさ 0 のファイル＝未選択は捨てる）。
 */
export function formDataToObject(formData: FormData, opts: FormDataOptions = {}): Record<string, unknown> {
  const emptyAsUndefined = opts.emptyAsUndefined ?? true;
  const arrays = new Set(opts.arrayKeys ?? []);
  const out: Record<string, unknown> = {};
  for (const key of new Set(formData.keys())) {
    if (key.startsWith('$ACTION_') || key === SUBMISSION_ID_FIELD) continue;
    const values = formData
      .getAll(key)
      .filter((v) => !(typeof v !== 'string' && v.size === 0 && v.name === ''))
      .filter((v) => !(typeof v === 'string' && emptyAsUndefined && v === ''));
    if (arrays.has(key)) out[key] = values;
    else if (values.length === 0) out[key] = undefined;
    else out[key] = values.length === 1 ? values[0] : values;
  }
  return out;
}

/** 書き戻し用の入力値（文字列だけ）。 */
function echoValues(formData: FormData, omit: ReadonlySet<string>): Record<string, string | string[]> {
  const out: Record<string, string | string[]> = {};
  for (const key of new Set(formData.keys())) {
    if (key.startsWith('$ACTION_') || key === SUBMISSION_ID_FIELD || omit.has(key)) continue;
    const strings = formData.getAll(key).filter((v): v is string => typeof v === 'string');
    if (strings.length) out[key] = strings.length === 1 ? strings[0]! : strings;
  }
  return out;
}

/** 本処理の戻り値。どれも省略可。 */
export type ActionResult = { message?: string; redirectTo?: string; revalidate?: string[] } | void;

export type FormActionOptions<Schema extends z.ZodType<Record<string, unknown>>, Ctx> = {
  schema: Schema;
  /**
   * 認証・権限の確認。権限がなければ ActionError を投げる（文言が画面に出る）。返した値は handler の ctx になる。
   * 例: const session = await auth(); if (!session) throw new ActionError('ログインしてください'); return session;
   */
  authorize?: () => Promise<Ctx> | Ctx;
  handler: (data: z.output<Schema>, ctx: Ctx) => Promise<ActionResult> | ActionResult;
  /** 成功時の既定の文言。 */
  successMessage?: string;
  /** 成功時に必ず再検証するパス（handler の revalidate と合わせて実行する）。 */
  revalidate?: string[];
  /** 書き戻さない項目（password など）。 */
  omitValues?: readonly string[];
  /** 二重送信の判定。フォームに hidden の SUBMISSION_ID_FIELD があるときだけ使う。 */
  dedupe?: Dedupe;
  formData?: FormDataOptions;
  /** 想定外の例外の記録（既定 console.error）。利用者には genericError の文言だけ返す。 */
  onError?: (error: unknown) => void;
  genericError?: string;
};

/** zod の検証エラーを項目ごとの文言にする（入れ子のパスは 'a.b' で連結）。 */
export function toFieldErrors(error: z.ZodError): Record<string, string[]> {
  const out: Record<string, string[]> = {};
  for (const issue of error.issues) {
    const key = issue.path.length ? issue.path.map(String).join('.') : '_form';
    (out[key] ??= []).push(issue.message);
  }
  return out;
}

/** (prevState, formData) => Promise<FormState> の Server Action 本体を作る。 */
export function createFormAction<Schema extends z.ZodType<Record<string, unknown>>, Ctx = undefined>(
  opts: FormActionOptions<Schema, Ctx>,
): (prev: FormState, formData: FormData) => Promise<FormState> {
  const omit = new Set(opts.omitValues ?? []);
  const generic = opts.genericError ?? '処理中にエラーが発生しました。時間をおいて、もう一度お試しください。';
  const onError = opts.onError ?? ((e: unknown) => console.error('[server-action]', e));

  return async (_prev, formData) => {
    const values = echoValues(formData, omit);
    const fail = (message: string | null, fieldErrors: Record<string, string[]> = {}): FormState => ({ ok: false, fieldErrors, message, values });
    let redirectTo: string | undefined;
    let state: FormState;
    let claimed: string | undefined;
    try {
      const ctx = (opts.authorize ? await opts.authorize() : undefined) as Ctx;

      const parsed = opts.schema.safeParse(formDataToObject(formData, opts.formData));
      if (!parsed.success) {
        const fieldErrors = toFieldErrors(parsed.error);
        const { _form, ...rest } = fieldErrors;
        return fail(_form?.join(' ') ?? '入力内容を確認してください。', rest);
      }

      // 検証に通ってから id を記録する（入力の誤りを直した再送信を二重送信と見なさない）
      const submissionId = formData.get(SUBMISSION_ID_FIELD);
      if (opts.dedupe && typeof submissionId === 'string' && submissionId) {
        if (await opts.dedupe.seen(submissionId)) return fail('同じ内容はすでに送信されています。');
        claimed = submissionId;
      }

      const result = (await opts.handler(parsed.data, ctx)) || {};
      for (const path of new Set([...(opts.revalidate ?? []), ...(result.revalidate ?? [])])) revalidatePath(path);
      redirectTo = result.redirectTo;
      state = { ok: true, fieldErrors: {}, message: result.message ?? opts.successMessage ?? null, values: {} };
    } catch (error) {
      // handler の中で呼んだ redirect() / notFound() などはここで投げ直す
      unstable_rethrow(error);
      if (claimed) await opts.dedupe?.release?.(claimed);
      if (error instanceof ActionError) return fail(error.message, error.fieldErrors);
      onError(error);
      return fail(generic);
    }
    // redirect() は例外で抜けるので try の外で呼ぶ。外部 URL へは飛ばさない（オープンリダイレクト対策）
    if (redirectTo) {
      if (!redirectTo.startsWith('/') || redirectTo.startsWith('//') || redirectTo.startsWith('/\\')) {
        throw new Error(`redirectTo はサイト内のパス（/ で始まる）にしてください: ${redirectTo}`);
      }
      redirect(redirectTo);
    }
    return state;
  };
}
