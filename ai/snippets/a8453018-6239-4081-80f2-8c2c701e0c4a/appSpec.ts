/**
 * 業務システムの「仕様」（データの種類・項目・権限）の型と検証。appRuntime / appUi が使う。
 * 名前は英小文字・数字・アンダースコアに限る（SQL の識別子として使うため、検査してから埋め込む）。
 * 入力の検証は 1 か所（validateRecord）にまとめ、API・画面・CSV 取り込みで同じ規則を使う。
 */
import { DEFAULT_EXTENSIONS, FILE_TYPES } from './appFiles';
import { placeholders } from './appWorkflow';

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
export type Attachments = {
  /** 1 ファイルの上限（バイト）。既定 5MB・上限 20MB。 */
  maxBytes?: number;
  /** 1 件のデータに付けられるファイルの数。既定 10。 */
  maxFiles?: number;
  /** 許可する拡張子（appFiles の FILE_TYPES のうち）。既定は pdf・画像・txt・csv・Office 文書。 */
  extensions?: readonly string[];
};
export type Transition = {
  name: string;
  label?: string;
  /** この遷移を始められる状態。 */
  from: readonly string[];
  to: string;
  /** 実行できる役割。 */
  roles: readonly string[];
  /** 状態を動かすために必要な、別々の人の実行回数（既定 1）。 */
  approvals?: number;
  comment?: 'none' | 'optional' | 'required';
  /** true なら、データを作った本人は実行できない（承認の自己完結を防ぐ）。 */
  notSelf?: boolean;
};
export type Workflow = {
  /** 状態を持つ項目（type: 'enum'）。画面や API の更新では変更できず、遷移でだけ変わる。 */
  field: string;
  initial: string;
  transitions: readonly Transition[];
  /** この状態のデータは更新・削除・添付の変更ができない（承認済みの確定など）。 */
  locked?: readonly string[];
};
export type NotifyRule = {
  on: 'create' | 'update' | 'delete' | `transition:${string}`;
  /** 通知先: 役割名、または 'creator'（作成者）。操作した本人には送らない。 */
  to: readonly string[];
  /** 本文。{{項目名}} と {{id}} {{actor}} {{entity}} {{state}} {{comment}} を使える。 */
  message: string;
};
export type Entity = {
  name: string;
  label?: string;
  fields: readonly Field[];
  /** ファイルの添付を許可する（true で既定の設定）。 */
  attachments?: boolean | Attachments;
  workflow?: Workflow;
  notify?: readonly NotifyRule[];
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
const RESERVED_ENTITIES = new Set(['users', 'sessions', 'audit', 'meta', 'login', 'logout', 'me', 'export', 'notifications', 'attachments', 'approvals', 'history', 'outbox', 'password', 'password_resets', 'mfa', 'mfa_recovery']);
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
      return { ...f, label: f.label ?? f.name, ...(e.workflow?.field === f.name ? { required: true } : {}) };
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
  for (const e of entities) checkExtras(e, roleNames);
  const out = { name: spec.name.trim(), entities, roles };
  // 遷移を実行する役割・通知を受ける役割は、そのデータを読めること（読めないと画面を開けない・件名などが漏れる）
  for (const e of entities) {
    for (const t of e.workflow?.transitions ?? []) for (const r of t.roles) if (!can(out, r, e.name, 'read')) throw new SpecError(`遷移 ${e.name}.${t.name} の役割 ${r} が ${e.name} を読めません（roles の can に read を足してください）`);
    for (const n of e.notify ?? []) for (const r of n.to) if (r !== 'creator' && !can(out, r, e.name, 'read')) throw new SpecError(`通知 ${e.name}.${n.on} の宛先 ${r} が ${e.name} を読めません（通知に件名などが含まれるため）`);
  }
  return out;
}

/** 添付の設定（既定値を補う）。許可していないデータは null。 */
export function attachmentsOf(e: Entity): Required<Attachments> | null {
  if (!e.attachments) return null;
  const a = e.attachments === true ? {} : e.attachments;
  return { maxBytes: a.maxBytes ?? 5_000_000, maxFiles: a.maxFiles ?? 10, extensions: a.extensions ?? DEFAULT_EXTENSIONS };
}

const CHECK_NAME = /^[a-z][a-z0-9_]{0,39}$/;
/** 承認フロー・通知・添付の設定を検査する。 */
function checkExtras(e: Entity, roleNames: Set<string>): void {
  const at = e.attachments ? attachmentsOf(e)! : null;
  if (at) {
    if (!Number.isInteger(at.maxBytes) || at.maxBytes < 1 || at.maxBytes > 20_000_000) throw new SpecError(`attachments.maxBytes は 1〜20000000 の整数にしてください: ${e.name}`);
    if (!Number.isInteger(at.maxFiles) || at.maxFiles < 1 || at.maxFiles > 100) throw new SpecError(`attachments.maxFiles は 1〜100 の整数にしてください: ${e.name}`);
    if (!at.extensions.length || at.extensions.some((x) => !FILE_TYPES[x])) throw new SpecError(`attachments.extensions に許可できない拡張子があります（html・svg・実行ファイルは不可）: ${e.name}`);
  }
  const wf = e.workflow;
  const vars = new Set(['id', 'actor', 'entity', 'state', 'comment', ...e.fields.map((f) => f.name)]);
  if (wf) {
    const f = e.fields.find((x) => x.name === wf.field);
    if (!f || f.type !== 'enum') throw new SpecError(`workflow.field は enum の項目にしてください: ${e.name}.${wf.field}`);
    const states = new Set(f.options);
    if (!states.has(wf.initial)) throw new SpecError(`workflow.initial が options にありません: ${e.name}`);
    if (!wf.transitions.length) throw new SpecError(`workflow.transitions が空です: ${e.name}`);
    const seen = new Set<string>();
    for (const t of wf.transitions) {
      if (!CHECK_NAME.test(t.name) || seen.has(t.name)) throw new SpecError(`遷移名が不正か重複しています: ${e.name}.${t.name}`);
      seen.add(t.name);
      if (!t.from.length || t.from.some((x) => !states.has(x)) || !states.has(t.to)) throw new SpecError(`遷移の状態が options にありません: ${e.name}.${t.name}`);
      if (t.from.includes(t.to)) throw new SpecError(`遷移の from と to が同じです: ${e.name}.${t.name}`);
      if (!t.roles.length || t.roles.some((r) => !roleNames.has(r))) throw new SpecError(`遷移の roles に存在しない役割があります: ${e.name}.${t.name}`);
      if (t.approvals !== undefined && (!Number.isInteger(t.approvals) || t.approvals < 1 || t.approvals > 10)) throw new SpecError(`approvals は 1〜10 の整数にしてください: ${e.name}.${t.name}`);
      if (t.comment !== undefined && !['none', 'optional', 'required'].includes(t.comment)) throw new SpecError(`comment が不正です: ${e.name}.${t.name}`);
    }
    if (wf.locked?.some((x) => !states.has(x))) throw new SpecError(`workflow.locked が options にありません: ${e.name}`);
  }
  const events = new Set(['create', 'update', 'delete', ...(wf?.transitions.map((t) => `transition:${t.name}`) ?? [])]);
  for (const n of e.notify ?? []) {
    if (!events.has(n.on)) throw new SpecError(`notify.on が不正です（遷移は承認フローで定義したもの）: ${e.name}.${n.on}`);
    if (!n.to.length || n.to.some((r) => r !== 'creator' && !roleNames.has(r))) throw new SpecError(`notify.to に存在しない役割があります: ${e.name}.${n.on}`);
    if (!n.message?.trim() || n.message.length > 500) throw new SpecError(`notify.message は 1〜500 文字にしてください: ${e.name}.${n.on}`);
    const bad = placeholders(n.message).find((p) => !vars.has(p));
    if (bad !== undefined) throw new SpecError(`notify.message に使えない {{${bad}}} があります: ${e.name}.${n.on}`);
  }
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
