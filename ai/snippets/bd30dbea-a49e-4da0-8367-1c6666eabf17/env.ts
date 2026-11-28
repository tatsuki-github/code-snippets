/**
 * 環境変数を zod で検証し、型つきで読む（Next.js 16。サーバー専用と NEXT_PUBLIC_ を分ける）。
 * - createEnv を呼んだ時点で一度だけ検証する（env.ts はモジュールとして 1 回だけ評価される）。足りない・不正な変数名を一覧にして投げる（値は出さない）。
 * - サーバー専用の値をクライアント（ブラウザ）で読もうとすると例外にする。クライアントでは client の項目だけを検証する。
 * - NEXT_PUBLIC_ の値はビルド時に「process.env.NEXT_PUBLIC_X という字面」だけが置き換わる。だから clientRuntimeEnv に 1 つずつ書く
 *   （process.env をまるごと渡すとブラウザでは空になる）。
 *
 * 置き場所: lib/env.ts（サーバー専用の値を使う場所からだけ import する）。起動時に落としたいなら instrumentation.ts の register() で
 *   import するか、next.config.ts の先頭で import './lib/env'（ビルド時に検証）する。
 * 注意:
 * - NEXT_PUBLIC_ の値はビルド後に変えても反映されない（イメージを環境ごとに作り直すか、サーバーから渡す）。
 * - Docker のビルドなど値がない場面では skipValidation: process.env.SKIP_ENV_VALIDATION === '1' で検証を飛ばせる（型は信用できなくなる）。
 * - サーバー専用の値が Client Component の props に紛れないよう、必要なら React の taint API（experimental.taint）も使う。
 */
import { z } from 'zod';

export class EnvError extends Error {
  constructor(readonly missing: string[], readonly invalid: { name: string; message: string }[]) {
    super(
      [
        '環境変数の設定に誤りがあります。',
        ...missing.map((n) => `  - ${n}: 未設定`),
        ...invalid.map((i) => `  - ${i.name}: ${i.message}`),
      ].join('\n'),
    );
    this.name = 'EnvError';
  }
}

export type CreateEnvOptions<S extends z.ZodRawShape, C extends z.ZodRawShape> = {
  /** サーバー専用（NEXT_PUBLIC_ で始めない）。 */
  server: S;
  /** ブラウザでも読む値（NEXT_PUBLIC_ で始める）。 */
  client: C;
  /** client の各項目を process.env.NEXT_PUBLIC_X の字面で渡す（ビルド時の置き換えのため）。 */
  clientRuntimeEnv: { [K in keyof C]: string | undefined };
  /** サーバー側で読む元（既定 process.env）。テストで差し替える。 */
  runtimeEnv?: Record<string, string | undefined>;
  /** 既定 typeof window === 'undefined'。 */
  isServer?: boolean;
  /** 空文字を未設定と見なす（既定 true。.env の `FOO=` を未設定として扱う）。 */
  emptyStringAsUndefined?: boolean;
  skipValidation?: boolean;
};

export type Env<S extends z.ZodRawShape, C extends z.ZodRawShape> = Readonly<z.output<z.ZodObject<S>> & z.output<z.ZodObject<C>>>;

export function createEnv<S extends z.ZodRawShape, C extends z.ZodRawShape>(opts: CreateEnvOptions<S, C>): Env<S, C> {
  const serverKeys = Object.keys(opts.server);
  const clientKeys = Object.keys(opts.client);
  const wrongServer = serverKeys.filter((k) => k.startsWith('NEXT_PUBLIC_'));
  if (wrongServer.length) throw new Error(`server に NEXT_PUBLIC_ の変数があります（ブラウザへ漏れます）: ${wrongServer.join(', ')}`);
  const wrongClient = clientKeys.filter((k) => !k.startsWith('NEXT_PUBLIC_'));
  if (wrongClient.length) throw new Error(`client の変数は NEXT_PUBLIC_ で始めてください: ${wrongClient.join(', ')}`);
  const missingRuntime = clientKeys.filter((k) => !(k in opts.clientRuntimeEnv));
  if (missingRuntime.length) throw new Error(`clientRuntimeEnv に書かれていない変数があります: ${missingRuntime.join(', ')}`);

  const isServer = opts.isServer ?? typeof window === 'undefined';
  const emptyAsUndefined = opts.emptyStringAsUndefined ?? true;
  const source: Record<string, string | undefined> = { ...(isServer ? (opts.runtimeEnv ?? process.env) : {}), ...opts.clientRuntimeEnv };
  const input: Record<string, string | undefined> = {};
  for (const k of isServer ? [...serverKeys, ...clientKeys] : clientKeys) {
    const v = source[k];
    input[k] = emptyAsUndefined && v === '' ? undefined : v;
  }

  let values: Record<string, unknown>;
  if (opts.skipValidation) {
    values = input;
  } else {
    const schema = z.object(isServer ? { ...opts.server, ...opts.client } : opts.client);
    const parsed = schema.safeParse(input);
    if (!parsed.success) {
      const missing = new Set<string>();
      const invalid: { name: string; message: string }[] = [];
      for (const issue of parsed.error.issues) {
        const name = String(issue.path[0] ?? '(不明)');
        if (input[name] === undefined) missing.add(name);
        else invalid.push({ name, message: issue.message });
      }
      throw new EnvError([...missing].sort(), invalid);
    }
    values = parsed.data as Record<string, unknown>;
  }

  const serverOnly = new Set(serverKeys);
  return new Proxy(Object.freeze(values), {
    get(target, prop, receiver) {
      if (typeof prop === 'string' && serverOnly.has(prop) && !isServer) {
        throw new Error(`サーバー専用の環境変数 ${prop} をクライアントで読もうとしました`);
      }
      return Reflect.get(target, prop, receiver);
    },
    set() {
      throw new Error('環境変数は書き換えられません');
    },
  }) as Env<S, C>;
}
