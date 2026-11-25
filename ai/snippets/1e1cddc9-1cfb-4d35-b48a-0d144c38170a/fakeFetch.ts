// テスト用の fetch。サーバーを立てずに、外部 API を呼ぶコードの成功・失敗・再試行を確かめる。
// - メソッドと URL（/users/:id の形・正規表現・関数）で応答を決める。同じ経路に複数の応答を順番に積める
// - 呼ばれた内容（メソッド・URL・ヘッダー・本文）を記録し、あとで確認できる
// - 登録していない URL は例外にして、登録済みの経路の一覧を出す（本物の外部へ出ていかない）
// - assertDone() で「使われなかった応答」を見つける（呼ぶはずの API を呼んでいない不具合）

export type Recorded = {
  method: string;
  url: URL;
  headers: Record<string, string>;
  body: string | null;
  json<T = unknown>(): T;
};
type Reply =
  | Response
  | {
      status?: number;
      headers?: Record<string, string>;
      json?: unknown;
      body?: string;
      delayMs?: number;
    }
  | ((req: Recorded & { params: Record<string, string> }) => Response | Promise<Response>);
type Route = {
  method: string;
  match: (u: URL) => Record<string, string> | null;
  label: string;
  replies: { reply: Reply | 'network-error'; times: number }[];
  persist: Reply | 'network-error' | null;
  hits: number;
};

export class FakeFetchError extends Error {}

const compile = (pattern: string | RegExp | ((u: URL) => boolean), base: string) => {
  if (typeof pattern === 'function') return (u: URL) => (pattern(u) ? {} : null);
  if (pattern instanceof RegExp)
    return (u: URL) => {
      const m = pattern.exec(u.href) ?? pattern.exec(u.pathname + u.search);
      return m ? { ...(m.groups ?? {}) } : null;
    };
  const target = new URL(pattern, base);
  const names: string[] = [];
  const re = new RegExp(
    '^' +
      target.pathname
        .replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
        .replace(/:(\w+)/g, (_, n: string) => (names.push(n), '([^/]+)'))
        .replace(/\\\*/g, '.*') +
      '/?$',
  );
  const query = [...target.searchParams];
  return (u: URL) => {
    if (u.origin !== target.origin) return null;
    const m = re.exec(u.pathname);
    if (!m) return null;
    for (const [k, v] of query) if (u.searchParams.get(k) !== v) return null;
    return Object.fromEntries(names.map((n, i) => [n, decodeURIComponent(m[i + 1]!)]));
  };
};

export class FakeFetch {
  readonly calls: Recorded[] = [];
  #routes: Route[] = [];
  constructor(private readonly base = 'http://localhost') {}

  /** 応答を登録する。times 回使ったら次の応答へ。persist: true なら使い切っても残る */
  on(method: string, pattern: string | RegExp | ((u: URL) => boolean), reply: Reply, opts: { times?: number; persist?: boolean } = {}) {
    const m = method.toUpperCase();
    const label = `${m} ${pattern instanceof RegExp ? pattern : typeof pattern === 'function' ? '(関数)' : pattern}`;
    let r = this.#routes.find((x) => x.label === label);
    if (!r)
      this.#routes.push(
        (r = {
          method: m,
          match: compile(pattern, this.base),
          label,
          replies: [],
          persist: null,
          hits: 0,
        }),
      );
    if (opts.persist) r.persist = reply;
    else r.replies.push({ reply, times: opts.times ?? 1 });
    return this;
  }
  get = (p: string | RegExp, reply: Reply, o?: { times?: number; persist?: boolean }) => this.on('GET', p, reply, o);
  post = (p: string | RegExp, reply: Reply, o?: { times?: number; persist?: boolean }) => this.on('POST', p, reply, o);
  /** 接続できない（fetch が TypeError で失敗する）を模す */
  networkError(method: string, pattern: string | RegExp, opts: { times?: number } = {}) {
    const m = method.toUpperCase();
    this.on(m, pattern, new Response(null), opts);
    const r = this.#routes.find((x) => x.label === `${m} ${pattern}`)!;
    r.replies[r.replies.length - 1]!.reply = 'network-error';
    return this;
  }

  /** fetch と同じ形の関数（globalThis.fetch に差し替えるか、依存として渡す） */
  readonly fetch = async (input: string | URL | Request, init: RequestInit = {}): Promise<Response> => {
    const req = input instanceof Request ? input : null;
    const url = new URL(req ? req.url : String(input), this.base);
    const method = (init.method ?? req?.method ?? 'GET').toUpperCase();
    const headers: Record<string, string> = {};
    new Headers(req?.headers).forEach((v, k) => (headers[k] = v));
    new Headers(init.headers).forEach((v, k) => (headers[k] = v));
    const rawBody = init.body ?? (req && req.body ? await req.clone().text() : null);
    const body =
      rawBody === null || rawBody === undefined
        ? null
        : typeof rawBody === 'string'
          ? rawBody
          : rawBody instanceof URLSearchParams
            ? rawBody.toString()
            : await new Response(rawBody as BodyInit).text();
    const rec: Recorded = {
      method,
      url,
      headers,
      body,
      json<T>() {
        if (body === null) throw new FakeFetchError(`${method} ${url.href} に本文が無い`);
        return JSON.parse(body) as T;
      },
    };
    this.calls.push(rec);
    if (init.signal?.aborted) throw init.signal.reason ?? new DOMException('Aborted', 'AbortError');
    for (const r of this.#routes) {
      if (r.method !== method && r.method !== '*') continue;
      const params = r.match(url);
      if (!params) continue;
      const next = r.replies[0];
      const reply = next ? next.reply : r.persist;
      if (!reply) continue; // 使い切った経路は飛ばす（同じ URL の別の経路があれば使う）
      if (next && --next.times <= 0) r.replies.shift();
      r.hits++;
      if (reply === 'network-error') throw new TypeError(`fetch failed（FakeFetch: ${r.label}）`);
      return this.#respond(reply, { ...rec, params }, init.signal ?? null);
    }
    const known = this.#routes.map((r) => `  ${r.label}（残り ${r.replies.reduce((n, x) => n + x.times, 0)}${r.persist ? '・常時' : ''}）`).join('\n');
    throw new FakeFetchError(`登録されていない呼び出し: ${method} ${url.href}\n登録済み:\n${known || '  なし'}`);
  };

  async #respond(reply: Reply, req: Recorded & { params: Record<string, string> }, signal: AbortSignal | null): Promise<Response> {
    if (typeof reply === 'function') return reply(req);
    if (reply instanceof Response) return reply.clone();
    if (reply.delayMs) {
      await new Promise<void>((resolve, reject) => {
        const t = setTimeout(resolve, reply.delayMs);
        signal?.addEventListener('abort', () => (clearTimeout(t), reject(signal.reason ?? new DOMException('Aborted', 'AbortError'))), { once: true });
      });
    }
    const headers = new Headers(reply.headers);
    let body: string | null = reply.body ?? null;
    if (reply.json !== undefined) {
      body = JSON.stringify(reply.json);
      if (!headers.has('content-type')) headers.set('content-type', 'application/json');
    }
    const status = reply.status ?? 200;
    return new Response(status === 204 || status === 304 ? null : body, {
      status,
      headers,
    });
  }

  /** 条件に合う呼び出し */
  callsTo(method: string, pathOrRe: string | RegExp) {
    return this.calls.filter((c) => c.method === method.toUpperCase() && (typeof pathOrRe === 'string' ? c.url.pathname === pathOrRe : pathOrRe.test(c.url.href)));
  }

  /** 積んだ応答が全部使われたか（persist の経路は 1 回も呼ばれなければ未使用として扱う） */
  assertDone() {
    const left = this.#routes.filter((r) => r.replies.length || (r.persist && r.hits === 0));
    if (left.length) throw new FakeFetchError(`使われなかった応答があります:\n${left.map((r) => `  ${r.label}`).join('\n')}`);
  }

  reset() {
    this.calls.length = 0;
    this.#routes = [];
  }
}
