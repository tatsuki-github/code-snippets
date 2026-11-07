import { HttpError, json, readJson, type App, type Ctx } from './httpApp';
import { parseOrThrow, queryObject, v, type Schema } from './validateInput';

/** リソース 1 種類ぶんの CRUD API（一覧・取得・作成・更新・削除）を登録する。楽観ロック（version）・ページング・並び替え・認可フック付き。 */
export type Entity = { id: string; version: number };
export type ListQuery = { limit: number; offset: number; sort: { field: string; desc: boolean } | null; filter: Record<string, string> };
/**
 * DB 実装では、一意制約違反・外部キー違反などを HttpError(409, ...) に変換して投げること（そのままでは 500 になる）。
 * list の filter は完全一致のみ。部分一致・全文検索が必要なら Repository 側で独自のクエリ条件を追加する。
 */
export interface Repository<T extends Entity> {
  list(q: ListQuery): Promise<{ items: T[]; total: number }>;
  get(id: string): Promise<T | null>;
  create(data: Omit<T, 'id' | 'version'>): Promise<T>;
  /** expectedVersion が現在値と異なる場合は 'conflict'、存在しなければ null。 */
  update(id: string, data: Partial<Omit<T, 'id' | 'version'>>, expectedVersion: number): Promise<T | 'conflict' | null>;
  delete(id: string): Promise<boolean>;
}
export type CrudOptions<T extends Entity, C, U> = {
  repo: Repository<T>;
  createSchema: Schema<C>;
  updateSchema: Schema<U>;
  sortable: readonly string[];
  filterable?: readonly string[];
  maxLimit?: number;
  /**
   * 例外を投げると拒否（401/403）。action: list | read | create | update | delete。
   * read / update / delete は 2 回呼ばれる: ①対象を取得する前（entity なし。権限のない人に「ID が存在するか」を 404 と 403 の違いで教えないため）、②取得した対象ごと（entity あり）。
   * entity を参照する実装は、undefined の場合を許容すること。
   */
  authorize?: (c: Ctx, action: 'list' | 'read' | 'create' | 'update' | 'delete', entity?: T) => void | Promise<void>;
};

export function registerCrud<T extends Entity, C extends Omit<T, 'id' | 'version'>, U extends Partial<Omit<T, 'id' | 'version'>>>(app: App, base: string, o: CrudOptions<T, C, U>): void {
  const auth = o.authorize ?? (() => undefined);
  const maxLimit = o.maxLimit ?? 100;
  const queryShape = v.object({ limit: v.number({ int: true, min: 1, max: maxLimit, coerce: true }).default(20), offset: v.number({ int: true, min: 0, coerce: true }).default(0), sort: v.string({ max: 50 }).optional() });

  app.get(base, async (c) => {
    await auth(c, 'list');
    const raw = queryObject(c.url);
    const { limit, offset, sort } = parseOrThrow(queryShape, raw);
    let sortSpec: ListQuery['sort'] = null;
    if (sort) {
      const field = sort.replace(/^-/, '');
      if (!o.sortable.includes(field)) throw new HttpError(422, `sort は ${o.sortable.join(', ')} から指定してください`, 'validation_error');
      sortSpec = { field, desc: sort.startsWith('-') };
    }
    const filter = Object.fromEntries((o.filterable ?? []).filter((k) => raw[k] !== undefined).map((k) => [k, raw[k]!]));
    const { items, total } = await o.repo.list({ limit, offset, sort: sortSpec, filter });
    return json({ items, total, limit, offset });
  });

  app.post(base, async (c) => {
    await auth(c, 'create');
    const created = await o.repo.create(parseOrThrow(o.createSchema, await readJson(c.req)));
    return json(created, { status: 201, headers: { location: `${base}/${created.id}` } });
  });

  app.get(`${base}/:id`, async (c) => {
    await auth(c, 'read');
    const item = await o.repo.get(c.params.id!);
    if (!item) throw new HttpError(404, '見つかりません', 'not_found');
    await auth(c, 'read', item);
    return json(item);
  });

  /** 更新時は If-Match: <version> ヘッダー（または本文の version）が必要。他者が先に更新していたら 409。 */
  app.patch(`${base}/:id`, async (c) => {
    await auth(c, 'update');
    const current = await o.repo.get(c.params.id!);
    if (!current) throw new HttpError(404, '見つかりません', 'not_found');
    await auth(c, 'update', current);
    const body = (await readJson(c.req)) as Record<string, unknown>;
    const header = c.req.headers.get('if-match');
    const version = parseOrThrow(v.number({ int: true, min: 0, coerce: true }), header?.replace(/^W\//, '').replace(/^"(.*)"$/, '$1') ?? (typeof body === 'object' && body !== null ? body.version : undefined));
    const data = parseOrThrow(o.updateSchema, body);
    const result = await o.repo.update(c.params.id!, data, version);
    if (result === null) throw new HttpError(404, '見つかりません', 'not_found');
    if (result === 'conflict') throw new HttpError(409, '他のユーザーが先に更新しました。最新の内容を取得してやり直してください', 'version_conflict', { current });
    return json(result);
  });

  app.delete(`${base}/:id`, async (c) => {
    await auth(c, 'delete');
    const current = await o.repo.get(c.params.id!);
    if (!current) throw new HttpError(404, '見つかりません', 'not_found');
    await auth(c, 'delete', current);
    await o.repo.delete(c.params.id!);
    return new Response(null, { status: 204 });
  });
}

/** テスト・プロトタイプ用のメモリ実装。本番では ORM / SQL の実装に差し替える（同じ Repository インターフェース）。 */
export function createMemoryRepository<T extends Entity>(): Repository<T> {
  const rows = new Map<string, T>();
  return {
    async list({ limit, offset, sort, filter }) {
      let all = [...rows.values()].filter((r) => Object.entries(filter).every(([k, val]) => String((r as Record<string, unknown>)[k]) === val));
      if (sort) {
        const f = sort.field;
        all = all.sort((a, b) => {
          const x = (a as Record<string, unknown>)[f] as string | number, y = (b as Record<string, unknown>)[f] as string | number;
          return (x < y ? -1 : x > y ? 1 : 0) * (sort.desc ? -1 : 1);
        });
      }
      return { items: all.slice(offset, offset + limit), total: all.length };
    },
    async get(id) {
      return rows.get(id) ?? null;
    },
    async create(data) {
      const row = { ...data, id: crypto.randomUUID(), version: 1 } as unknown as T;
      rows.set(row.id, row);
      return row;
    },
    async update(id, data, expectedVersion) {
      const cur = rows.get(id);
      if (!cur) return null;
      if (cur.version !== expectedVersion) return 'conflict';
      const next = { ...cur, ...data, version: cur.version + 1 } as T;
      rows.set(id, next);
      return next;
    },
    async delete(id) {
      return rows.delete(id);
    },
  };
}
