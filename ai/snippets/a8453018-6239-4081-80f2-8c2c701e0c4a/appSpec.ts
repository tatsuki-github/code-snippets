/**
 * 業務システムの「仕様」（データの種類・項目・権限）の型と検証。appRuntime / appUi が使う。
 * 名前は英小文字・数字・アンダースコアに限る（SQL の識別子として使うため、検査してから埋め込む）。
 * 入力の検証は 1 か所（validateRecord）にまとめ、API・画面・CSV 取り込みで同じ規則を使う。
 */
export type FieldType = 'text' | 'longtext' | 'int' | 'number' | 'bool' | 'date' | 'email' | 'enum' | 'ref';
export type Field = {
  name: string;
  label?: string;
  type: FieldType;
  required?: boolean;
  unique?: boolean;
  /** enum の選択肢。 */
  options?: readonly string[];
  /** ref の参照先（entity の name）。 */
  ref?: string;
  min?: number;
  max?: number;
  maxLength?: number;
  default?: string | number | boolean;
  /** 検索（q=）の対象にする。省略時は text / email / enum を対象にする。 */
  searchable?: boolean;
};
export type Entity = {
  name: string;
  label?: string;
  fields: readonly Field[];
  /** 参照されたときの表示に使う項目（省略時は最初の text / email 項目）。 */
  display?: string;
};
export type Action = 'read' | 'create' | 'update' | 'delete';
/** can: '*'（すべて）か、データ名 → '*' または操作の一覧。'*' のキーはすべてのデータ。 */
export type Role = { name: string; label?: string; can: '*' | Record<string, '*' | readonly Action[]> };
export type AppSpec = { name: string; entities: readonly Entity[]; roles?: readonly Role[] };
export type NormalizedSpec = { name: string; entities: Entity[]; roles: Role[] };

export class SpecError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'SpecError';
  }
}

export const DEFAULT_ROLES: readonly Role[] = [
  { name: 'admin', label: '管理者', can: '*' },
  { name: 'editor', label: '編集者', can: { '*': ['read', 'create', 'update'] } },
  { name: 'viewer', label: '閲覧者', can: { '*': ['read'] } },
];
const NAME = /^[a-z][a-z0-9_]{0,39}$/;
const RESERVED_FIELDS = new Set(['id', 'revision', 'created_at', 'updated_at', 'created_by']);
const RESERVED_ENTITIES = new Set(['users', 'sessions', 'audit', 'meta', 'login', 'logout', 'me', 'export']);
const ACTIONS: readonly Action[] = ['read', 'create', 'update', 'delete'];
export const FIELD_TYPES: readonly FieldType[] = ['text', 'longtext', 'int', 'number', 'bool', 'date', 'email', 'enum', 'ref'];

/** 仕様を検査して、既定値（ラベル・役割）を補う。不正なら SpecError。 */
export function normalizeSpec(spec: AppSpec): NormalizedSpec {
  if (!spec.name?.trim()) throw new SpecError('name が空です');
  if (!spec.entities?.length) throw new SpecError('entities が空です');
  const names = new Set<string>();
  for (const e of spec.entities) {
    if (!NAME.test(e.name) || RESERVED_ENTITIES.has(e.name)) throw new SpecError(`データ名が不正か予約語です（英小文字・数字・_）: ${e.name}`);
    if (names.has(e.name)) throw new SpecError(`データ名が重複しています: ${e.name}`);
    names.add(e.name);
  }
  const entities: Entity[] = spec.entities.map((e) => {
    if (!e.fields?.length) throw new SpecError(`${e.name} の fields が空です`);
    const seen = new Set<string>();
    const fields = e.fields.map((f): Field => {
      if (!NAME.test(f.name) || RESERVED_FIELDS.has(f.name)) throw new SpecError(`項目名が不正か予約語です: ${e.name}.${f.name}`);
      if (seen.has(f.name)) throw new SpecError(`項目名が重複しています: ${e.name}.${f.name}`);
      seen.add(f.name);
      if (!FIELD_TYPES.includes(f.type)) throw new SpecError(`項目の種類が不正です: ${e.name}.${f.name}`);
      if (f.type === 'enum' && (!f.options?.length || f.options.some((o) => typeof o !== 'string' || !o.trim()) || new Set(f.options).size !== f.options.length)) throw new SpecError(`enum には重複のない options が必要です: ${e.name}.${f.name}`);
      if (f.type === 'ref' && (!f.ref || !names.has(f.ref))) throw new SpecError(`ref の参照先が存在しません: ${e.name}.${f.name} → ${String(f.ref)}`);
      if (f.min !== undefined && f.max !== undefined && f.min > f.max) throw new SpecError(`min が max より大きいです: ${e.name}.${f.name}`);
      if (f.default !== undefined && validateField(f, f.default).error) throw new SpecError(`default が項目の規則に合いません: ${e.name}.${f.name}`);
      return { ...f, label: f.label ?? f.name };
    });
    const display = e.display ?? fields.find((f) => f.type === 'text' || f.type === 'email')?.name;
    if (display !== undefined && !fields.some((f) => f.name === display)) throw new SpecError(`display の項目がありません: ${e.name}.${display}`);
    return { ...e, label: e.label ?? e.name, fields, ...(display ? { display } : {}) };
  });
  const roles = [...(spec.roles ?? DEFAULT_ROLES)];
  const roleNames = new Set<string>();
  for (const r of roles) {
    if (!NAME.test(r.name) || roleNames.has(r.name)) throw new SpecError(`役割名が不正か重複しています: ${r.name}`);
    roleNames.add(r.name);
    if (r.can !== '*') {
      for (const [entity, acts] of Object.entries(r.can)) {
        if (entity !== '*' && !names.has(entity)) throw new SpecError(`役割 ${r.name} に存在しないデータ名があります: ${entity}`);
        if (acts !== '*' && acts.some((a) => !ACTIONS.includes(a))) throw new SpecError(`役割 ${r.name} の操作が不正です: ${entity}`);
      }
    }
  }
  if (!roleNames.has('admin')) throw new SpecError('admin の役割が必要です');
  return { name: spec.name.trim(), entities, roles };
}

/** 役割がデータに対して操作できるか。許可されていないものはすべて拒否（明示した操作だけ許可）。 */
export function can(spec: NormalizedSpec, role: string, entity: string, action: Action): boolean {
  const r = spec.roles.find((x) => x.name === role);
  if (!r) return false;
  if (r.can === '*') return true;
  const acts = r.can[entity] ?? r.can['*'];
  return acts === '*' || (acts?.includes(action) ?? false);
}

export type Value = string | number | null;
const DATE = /^\d{4}-\d{2}-\d{2}$/;
/** 1 つの値を検査して、保存する値（bool は 0/1）にする。空は null。 */
export function validateField(f: Field, raw: unknown): { value?: Value; error?: string } {
  if (raw === undefined || raw === null || (typeof raw === 'string' && raw.trim() === '' && f.type !== 'longtext')) return { value: null };
  const num = (min: number, max: number, v: number): { value?: Value; error?: string } => {
    const lo = Math.max(f.min ?? -Infinity, min);
    const hi = Math.min(f.max ?? Infinity, max);
    return v < lo || v > hi ? { error: `${Number.isFinite(lo) ? lo : ''}〜${Number.isFinite(hi) ? hi : ''} の範囲で入力してください` } : { value: v };
  };
  switch (f.type) {
    case 'text':
    case 'longtext':
    case 'email': {
      if (typeof raw !== 'string') return { error: '文字列で入力してください' };
      const v = f.type === 'longtext' ? raw.replace(/\r\n?/g, '\n') : raw.trim();
      if (v === '') return { value: null };
      if (/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/.test(v)) return { error: '使えない文字が含まれています' };
      const max = f.maxLength ?? (f.type === 'longtext' ? 10000 : f.type === 'email' ? 254 : 200);
      if ([...v].length > max) return { error: `${max} 文字以内で入力してください` };
      if (f.type === 'email' && !/^[^\s@<>"']+@[^\s@<>"']+\.[^\s@<>"']+$/.test(v)) return { error: 'メールアドレスの形式が正しくありません' };
      return { value: v };
    }
    case 'int': {
      const v = typeof raw === 'number' ? raw : typeof raw === 'string' && /^-?\d{1,15}$/.test(raw.trim()) ? Number(raw.trim()) : NaN;
      return Number.isSafeInteger(v) ? num(-Number.MAX_SAFE_INTEGER, Number.MAX_SAFE_INTEGER, v) : { error: '整数で入力してください' };
    }
    case 'number': {
      const v = typeof raw === 'number' ? raw : typeof raw === 'string' && /^-?\d{1,15}(\.\d{1,10})?$/.test(raw.trim()) ? Number(raw.trim()) : NaN;
      return Number.isFinite(v) ? num(-1e15, 1e15, v) : { error: '数値で入力してください' };
    }
    case 'bool': {
      if (raw === true || raw === 'true' || raw === 'on' || raw === '1' || raw === 1) return { value: 1 };
      if (raw === false || raw === 'false' || raw === '0' || raw === 0) return { value: 0 };
      return { error: '真偽値で入力してください' };
    }
    case 'date': {
      const t = typeof raw === 'string' && DATE.test(raw.trim()) ? Date.parse(`${raw.trim()}T00:00:00Z`) : NaN;
      return !Number.isNaN(t) && new Date(t).toISOString().startsWith(raw as string) ? { value: (raw as string).trim() } : { error: '日付（YYYY-MM-DD）で入力してください' };
    }
    case 'enum':
      return typeof raw === 'string' && f.options!.includes(raw) ? { value: raw } : { error: `${f.options!.join(' / ')} のいずれかを選んでください` };
    case 'ref': {
      const v = typeof raw === 'number' ? raw : typeof raw === 'string' && /^\d{1,15}$/.test(raw.trim()) ? Number(raw.trim()) : NaN;
      return Number.isSafeInteger(v) && v > 0 ? { value: v } : { error: '参照先を選んでください' };
    }
  }
}

/**
 * レコードの入力を検査する。create は未指定の項目に default を使い、required の欠けを検出する。
 * update は渡された項目だけを検査する（required の項目を空にするのは不可）。未知の項目はエラー。
 */
export function validateRecord(entity: Entity, input: Record<string, unknown>, mode: 'create' | 'update'): { values: Record<string, Value>; errors: Record<string, string> } {
  const values: Record<string, Value> = {};
  const errors: Record<string, string> = {};
  const known = new Set(entity.fields.map((f) => f.name));
  for (const key of Object.keys(input)) if (!known.has(key)) errors[key] = '未知の項目です';
  for (const f of entity.fields) {
    const provided = Object.prototype.hasOwnProperty.call(input, f.name);
    if (!provided && mode === 'update') continue;
    const r = validateField(f, provided ? input[f.name] : undefined);
    if (r.error) {
      errors[f.name] = r.error;
      continue;
    }
    let v: Value = r.value ?? null;
    if (v === null && !provided && f.default !== undefined) v = validateField(f, f.default).value ?? null;
    if (v === null && f.type === 'bool') v = 0;
    if (v === null && f.required) errors[f.name] = '必須です';
    else values[f.name] = v;
  }
  return { values, errors };
}
