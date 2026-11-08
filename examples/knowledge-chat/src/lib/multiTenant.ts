/** マルチテナント（会社ごとのデータ分離）のリポジトリ層。すべての読み書きに tenantId を強制し、入力による tenantId の書き換えを拒否する。論理削除（復元・完全削除）対応。保存先は Adapter で差し替える。 */
export type Row = { id: string; tenantId: string; deletedAt?: string | null };
export interface Adapter<T extends Row> {
  find(where: Partial<T>): Promise<T[]>;
  insert(row: T): Promise<void>;
  /** where に一致する行だけを更新して件数を返す。 */
  update(where: Partial<T>, patch: Partial<T>): Promise<number>;
  delete(where: Partial<T>): Promise<number>;
}
export class TenantError extends Error {
  constructor(public readonly code: 'no_tenant' | 'tenant_override' | 'not_found', message: string) {
    super(message);
    this.name = 'TenantError';
  }
}

export type ScopedRepo<T extends Row> = ReturnType<typeof scopedRepo<T>>;
/**
 * tenantId に固定されたリポジトリ。他テナントの行は「存在しない」ものとして扱う（not_found）ので、ID 推測による越境アクセスを防ぐ。
 * softDelete: true なら remove は deletedAt を立てるだけで、通常の検索には出ない（withDeleted で参照、restore で復元、purge で完全削除）。
 */
export function scopedRepo<T extends Row>(adapter: Adapter<T>, tenantId: string, o: { softDelete?: boolean; newId?: () => string; now?: () => Date } = {}) {
  if (!tenantId || typeof tenantId !== 'string') throw new TenantError('no_tenant', 'tenantId is required');
  const soft = o.softDelete ?? false;
  const now = o.now ?? (() => new Date());
  const scope = (where: Partial<T> = {}) => ({ ...where, tenantId }) as Partial<T>;
  /** 利用者入力から渡された値に tenantId／id／deletedAt が混ざっていたら拒否（マスアサインメント対策）。 */
  const clean = (patch: Partial<T>): Partial<T> => {
    for (const k of ['tenantId', 'id', 'deletedAt'] as const) if (k in patch) throw new TenantError('tenant_override', `${k} cannot be set by input`);
    return patch;
  };
  const alive = (rows: T[]) => (soft ? rows.filter((r) => !r.deletedAt) : rows);

  async function mustGet(id: string, withDeleted = false): Promise<T> {
    const rows = await adapter.find(scope({ id } as Partial<T>));
    const row = withDeleted ? rows[0] : alive(rows)[0];
    if (!row) throw new TenantError('not_found', 'not found');
    return row;
  }
  return {
    tenantId,
    get: (id: string) => mustGet(id),
    list: async (where: Partial<T> = {}) => alive(await adapter.find(scope(clean(where as Partial<T>) as Partial<T>))),
    /** 論理削除済みも含めて検索（ごみ箱画面など）。 */
    withDeleted: (where: Partial<T> = {}) => adapter.find(scope(where)),
    async create(data: Omit<T, 'id' | 'tenantId' | 'deletedAt'> & Partial<Pick<T, 'id'>>): Promise<T> {
      const { id, ...rest } = data as Partial<T> & Record<string, unknown>;
      clean(rest as Partial<T>);
      const row = { ...rest, id: id ?? o.newId?.() ?? crypto.randomUUID(), tenantId, deletedAt: null } as unknown as T;
      await adapter.insert(row);
      return row;
    },
    async update(id: string, patch: Partial<T>): Promise<T> {
      clean(patch);
      await mustGet(id);
      await adapter.update(scope({ id } as Partial<T>), patch);
      return mustGet(id);
    },
    async remove(id: string): Promise<void> {
      await mustGet(id);
      if (soft) await adapter.update(scope({ id } as Partial<T>), { deletedAt: now().toISOString() } as Partial<T>);
      else await adapter.delete(scope({ id } as Partial<T>));
    },
    async restore(id: string): Promise<T> {
      if (!soft) throw new TenantError('not_found', 'softDelete is disabled');
      await mustGet(id, true);
      await adapter.update(scope({ id } as Partial<T>), { deletedAt: null } as Partial<T>);
      return mustGet(id);
    },
    /** 論理削除済みの行を完全に削除する（生きている行は消さない）。 */
    async purge(id: string): Promise<void> {
      const row = await mustGet(id, true);
      if (soft && !row.deletedAt) throw new TenantError('not_found', 'row is not soft-deleted');
      await adapter.delete(scope({ id } as Partial<T>));
    },
  };
}

/** メモリ上の Adapter（テスト・開発用）。 */
export function memoryAdapter<T extends Row>(): Adapter<T> & { rows: T[] } {
  const rows: T[] = [];
  const match = (r: T, w: Partial<T>) => Object.entries(w).every(([k, v]) => (r as Record<string, unknown>)[k] === v);
  return {
    rows,
    find: async (w) => rows.filter((r) => match(r, w)).map((r) => ({ ...r })),
    insert: async (r) => void rows.push({ ...r }),
    update: async (w, p) => rows.filter((r) => match(r, w)).map((r) => Object.assign(r, p)).length,
    delete: async (w) => {
      let n = 0;
      for (let i = rows.length - 1; i >= 0; i--) if (match(rows[i]!, w)) (rows.splice(i, 1), n++);
      return n;
    },
  };
}

/*
 * PostgreSQL の行レベルセキュリティ（アプリ側のバグがあっても越境させないための二重防御）:
 *   ALTER TABLE customers ENABLE ROW LEVEL SECURITY;
 *   ALTER TABLE customers FORCE ROW LEVEL SECURITY;
 *   CREATE POLICY tenant_isolation ON customers USING (tenant_id = current_setting('app.tenant_id')::uuid);
 *   -- 接続ごと（トランザクション内）に: SELECT set_config('app.tenant_id', $1, true);
 * 部分一意インデックスで論理削除と一意制約を両立: CREATE UNIQUE INDEX ON customers (tenant_id, email) WHERE deleted_at IS NULL;
 */
