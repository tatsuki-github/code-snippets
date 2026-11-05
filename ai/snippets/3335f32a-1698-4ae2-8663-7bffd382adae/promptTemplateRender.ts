/**
 * プロンプトテンプレート本文の変数抽出・置換・バリデーション（純関数）
 */

export type PromptTemplateVariable = {
  key: string;
  label: string;
  required: boolean;
  defaultValue?: string;
  /** 適用時に入力欄へ表示する説明（任意） */
  description?: string;
};

/** {{変数名}} の識別子。英数・_・ひらがな・カタカナ・漢字 */
export const VARIABLE_KEY_CHAR_CLASS = 'A-Za-z0-9_\\u3040-\\u30ff\\u4e00-\\u9fff';
const VARIABLE_PLACEHOLDER_RE = new RegExp(`\\{\\{([${VARIABLE_KEY_CHAR_CLASS}]+)\\}\\}`, 'g');
const VARIABLE_KEY_ONLY_RE = new RegExp(`^[${VARIABLE_KEY_CHAR_CLASS}]+$`);

export function isValidVariableKey(key: string): boolean {
  return VARIABLE_KEY_ONLY_RE.test(key);
}

/** optional メタ（defaultValue / description）を空文字除外でコピー */
export function pickVariableOptionalFields(
  v: Pick<PromptTemplateVariable, 'defaultValue' | 'description'>,
): Pick<PromptTemplateVariable, 'defaultValue' | 'description'> {
  const out: Pick<PromptTemplateVariable, 'defaultValue' | 'description'> = {};
  if (typeof v.defaultValue === 'string' && v.defaultValue.trim() !== '') {
    out.defaultValue = v.defaultValue.trim();
  }
  if (typeof v.description === 'string' && v.description.trim() !== '') {
    out.description = v.description.trim();
  }
  return out;
}

/** 本文から {{key}} を重複なく出現順で返す。不正 key は無視 */
export function extractVariableKeys(text: string): string[] {
  if (!text) {
    return [];
  }
  const seen = new Set<string>();
  const keys: string[] = [];
  const re = new RegExp(VARIABLE_PLACEHOLDER_RE.source, 'g');
  let match: RegExpExecArray | null;
  while ((match = re.exec(text)) !== null) {
    const key = match[1];
    if (!seen.has(key)) {
      seen.add(key);
      keys.push(key);
    }
  }
  return keys;
}

function resolveBody(parts: { body?: string; userPrompt?: string }): string {
  if (typeof parts.body === 'string') return parts.body;
  if (typeof parts.userPrompt === 'string') return parts.userPrompt;
  return '';
}

export function extractVariablesFromTemplate(parts: {
  body?: string;
  userPrompt?: string;
}): string[] {
  return extractVariableKeys(resolveBody(parts));
}

/**
 * 明示定義を優先し、本文中の未定義 key は label=key / required=true で追加。
 * 定義のみで本文に無い key は残す。
 */
export function mergeVariableDefs(template: {
  body?: string;
  userPrompt?: string;
  variables?: PromptTemplateVariable[];
}): PromptTemplateVariable[] {
  const fromBody = extractVariablesFromTemplate(template);
  const explicit = Array.isArray(template.variables) ? template.variables : [];
  const byKey = new Map<string, PromptTemplateVariable>();

  for (const v of explicit) {
    if (!v?.key || !isValidVariableKey(v.key)) {
      continue;
    }
    byKey.set(v.key, {
      key: v.key,
      label: (v.label && v.label.trim()) || v.key,
      required: Boolean(v.required),
      ...pickVariableOptionalFields(v),
    });
  }

  for (const key of fromBody) {
    if (!byKey.has(key)) {
      byKey.set(key, { key, label: key, required: true });
    }
  }

  const ordered: PromptTemplateVariable[] = [];
  const used = new Set<string>();
  for (const key of fromBody) {
    const def = byKey.get(key);
    if (def) {
      ordered.push(def);
      used.add(key);
    }
  }
  for (const [key, def] of byKey) {
    if (!used.has(key)) {
      ordered.push(def);
    }
  }
  return ordered;
}

/** 未指定 key は空文字に置換 */
export function renderTemplate(text: string, values: Record<string, string>): string {
  if (!text) {
    return '';
  }
  const re = new RegExp(VARIABLE_PLACEHOLDER_RE.source, 'g');
  return text.replace(re, (_m, key: string) => {
    return values[key] !== undefined ? values[key] : '';
  });
}

export type TemplatePreviewSegment =
  | { kind: 'text'; text: string }
  | { kind: 'var'; key: string; filled: boolean; display: string };

/**
 * プレビュー用に本文を text / var セグメントへ分割。
 * 入力済み var は display=入力値、未入力は display=`{{key}}`（または label）。
 */
export function buildTemplatePreviewSegments(
  text: string,
  values: Record<string, string>,
  labels?: Record<string, string>,
): TemplatePreviewSegment[] {
  if (!text) {
    return [];
  }
  const segments: TemplatePreviewSegment[] = [];
  const re = new RegExp(VARIABLE_PLACEHOLDER_RE.source, 'g');
  let lastIndex = 0;
  let match: RegExpExecArray | null;
  while ((match = re.exec(text)) !== null) {
    if (match.index > lastIndex) {
      segments.push({ kind: 'text', text: text.slice(lastIndex, match.index) });
    }
    const key = match[1];
    const raw = values[key] ?? '';
    const filled = raw.trim() !== '';
    const label = labels?.[key]?.trim() || key;
    segments.push({
      kind: 'var',
      key,
      filled,
      display: filled ? raw : `{{${label}}}`,
    });
    lastIndex = match.index + match[0].length;
  }
  if (lastIndex < text.length) {
    segments.push({ kind: 'text', text: text.slice(lastIndex) });
  }
  return segments;
}

/** 変数周辺の短い文脈（入力の手がかり） */
export function variableContextSnippet(
  text: string,
  key: string,
  radius = 18,
): string | null {
  if (!text || !key) {
    return null;
  }
  const needle = `{{${key}}}`;
  const idx = text.indexOf(needle);
  if (idx < 0) {
    return null;
  }
  const start = Math.max(0, idx - radius);
  const end = Math.min(text.length, idx + needle.length + radius);
  const prefix = start > 0 ? '…' : '';
  const suffix = end < text.length ? '…' : '';
  return `${prefix}${text.slice(start, end).replace(/\s+/g, ' ').trim()}${suffix}`;
}

/** textarea の選択範囲に `{{key}}` を挿入し、新しい文字列とキャレット位置を返す */
export function insertVariablePlaceholder(
  text: string,
  selectionStart: number,
  selectionEnd: number,
  key: string,
): { text: string; caret: number } {
  const safeKey = key.trim();
  const token = `{{${safeKey}}}`;
  const start = Math.max(0, Math.min(selectionStart, text.length));
  const end = Math.max(start, Math.min(selectionEnd, text.length));
  const next = `${text.slice(0, start)}${token}${text.slice(end)}`;
  return { text: next, caret: start + token.length };
}

/**
 * 本文・既存定義から variables を追加マージ。既存 def のメタは保持。
 * 本文に無い定義（先行定義の孤児）は落とさない。
 * 明示削除は removeVariableDef + removeVariablePlaceholders（本文の `{{key}}` も除去）。
 * `preserveKeysFrom` は **新規 key の追加には使わない**（サーバ variables に無い systemPrompt 由来キーを
 * 開いただけで捏造して dirty にするのを防ぐ）。UI 非表示判定用に呼び出し側で参照する。
 */
export function syncVariableDefsFromTemplate(template: {
  body?: string;
  userPrompt?: string;
  /** @deprecated 新規 key 追加には使わない。互換のため受け取るが無視する */
  preserveKeysFrom?: string;
  variables?: PromptTemplateVariable[];
  /** @deprecated preserveKeys からの再追加が無くなったため不要。互換のため受け取るが無視する */
  omitKeys?: Iterable<string>;
}): PromptTemplateVariable[] {
  const bodyKeys = extractVariablesFromTemplate(template);
  const previous = Array.isArray(template.variables) ? template.variables : [];
  const result: PromptTemplateVariable[] = [];
  const seen = new Set<string>();

  const pushDef = (key: string, prev: PromptTemplateVariable | undefined): void => {
    if (seen.has(key) || !isValidVariableKey(key)) return;
    seen.add(key);
    if (prev) {
      result.push({
        key,
        label: (prev.label && prev.label.trim()) || key,
        required: Boolean(prev.required),
        ...pickVariableOptionalFields(prev),
      });
      return;
    }
    result.push({ key, label: key, required: true });
  };

  for (const v of previous) {
    if (!v?.key) continue;
    pushDef(v.key, v);
  }
  for (const key of bodyKeys) {
    pushDef(key, previous.find((v) => v.key === key));
  }
  return result;
}

/** 変数定義を明示削除 */
export function removeVariableDef(
  variables: PromptTemplateVariable[],
  key: string,
): PromptTemplateVariable[] {
  return variables.filter((v) => v.key !== key);
}

/**
 * 本文から指定 key の `{{key}}` を除去する（明示削除時に sync で定義が復活しないようにする）。
 * 不正 key はそのまま返す。
 */
export function removeVariablePlaceholders(text: string, key: string): string {
  const safeKey = key.trim();
  if (!safeKey || !isValidVariableKey(safeKey) || !text) {
    return text;
  }
  const re = new RegExp(`\\{\\{${safeKey}\\}\\}`, 'g');
  return text.replace(re, '');
}

/** 変数定義を追加（既存 key はそのまま） */
export function addVariableDef(
  variables: PromptTemplateVariable[],
  key: string,
): PromptTemplateVariable[] {
  const safeKey = key.trim();
  if (!safeKey || !isValidVariableKey(safeKey)) {
    return variables;
  }
  if (variables.some((v) => v.key === safeKey)) {
    return variables;
  }
  return [...variables, { key: safeKey, label: safeKey, required: true }];
}

export type RenderPromptTemplateResult =
  | { ok: true; body: string; userPrompt: string }
  | { ok: false; missingRequired: string[] };

export function renderPromptTemplate(
  template: {
    body?: string;
    userPrompt?: string;
    variables?: PromptTemplateVariable[];
  },
  values: Record<string, string>,
): RenderPromptTemplateResult {
  // 適用は本文のみ。定義だけの孤児キーは必須チェックに含めない
  const bodyKeys = new Set(extractVariablesFromTemplate(template));
  const defs = mergeVariableDefs(template).filter((d) => bodyKeys.has(d.key));
  const missingRequired = defs
    .filter((d) => d.required)
    .filter((d) => {
      const raw = values[d.key];
      const effective =
        raw !== undefined && raw !== ''
          ? raw
          : d.defaultValue !== undefined
            ? d.defaultValue
            : '';
      return effective.trim() === '';
    })
    .map((d) => d.key);

  if (missingRequired.length > 0) {
    return { ok: false, missingRequired };
  }

  const filled: Record<string, string> = { ...values };
  for (const d of defs) {
    if (filled[d.key] === undefined || filled[d.key] === '') {
      if (d.defaultValue !== undefined) {
        filled[d.key] = d.defaultValue;
      }
    }
  }

  const body = renderTemplate(resolveBody(template), filled);
  return {
    ok: true,
    body,
    /** Chat 挿入互換 */
    userPrompt: body,
  };
}

/** 公開グループ選択のトグル。最後の1件は外せない */
export function togglePromptTemplateGroupIds(
  groupIds: string[],
  groupId: string,
  checked: boolean,
): string[] {
  if (checked) {
    return groupIds.includes(groupId) ? groupIds : [...groupIds, groupId];
  }
  if (groupIds.length <= 1) {
    return groupIds;
  }
  return groupIds.filter((g) => g !== groupId);
}

/** エディタ用 groupIds をワークスペース内の有効グループに正規化し、空なら default を選ぶ */
export function normalizeEditorGroupIds(
  groupIds: string[],
  defaultGroupId: string,
  availableGroupIds: readonly string[],
): string[] {
  const available = new Set(availableGroupIds);
  const valid = groupIds.filter((g) => available.has(g));
  if (valid.length > 0) {
    return valid;
  }
  if (available.has(defaultGroupId)) {
    return [defaultGroupId];
  }
  const first = availableGroupIds[0];
  return first ? [first] : groupIds.length ? groupIds : [defaultGroupId];
}

export type PromptTemplateDraftComparable = {
  title: string;
  description?: string;
  body: string;
  scope: string;
  groupIds: string[];
  variables: PromptTemplateVariable[];
  editors?: string[];
};

type NormalizedPromptTemplateDraft = {
  title: string;
  description: string;
  body: string;
  scope: string;
  groupIds: string[];
  editors: string[];
  variables: Array<{
    key: string;
    label: string;
    required: boolean;
    defaultValue?: string;
    description?: string;
  }>;
};

/**
 * エディタの意味的差分比較用に下書きを正規化する。
 * title/description は保存時と同様に trim、空の任意フィールドは欠落扱い、groupIds はソート。
 */
export function normalizePromptTemplateDraftForCompare(
  draft: PromptTemplateDraftComparable,
): NormalizedPromptTemplateDraft {
  const scope = draft.scope || 'group';
  return {
    title: (draft.title ?? '').trim(),
    description: (draft.description ?? '').trim(),
    body: draft.body ?? '',
    scope,
    groupIds:
      scope === 'group'
        ? [...(Array.isArray(draft.groupIds) ? draft.groupIds : [])].sort()
        : [],
    editors: [...(Array.isArray(draft.editors) ? draft.editors : [])]
      .map((e) => e.trim().toLowerCase())
      .filter(Boolean)
      .sort(),
    variables: (Array.isArray(draft.variables) ? draft.variables : [])
      .map((v) => ({
        key: v.key,
        label: (v.label && v.label.trim()) || v.key,
        required: Boolean(v.required),
        ...pickVariableOptionalFields(v),
      }))
      // 順序差で dirty にならないよう key で安定化（system 保全キーの並び替え対策）
      .sort((a, b) => a.key.localeCompare(b.key, 'ja')),
  };
}

/** 初期スナップショットと現在値の意味的差分があるか（保存ボタン dirty 判定用） */
export function isPromptTemplateDraftDirty(
  current: PromptTemplateDraftComparable,
  initial: PromptTemplateDraftComparable,
): boolean {
  return (
    JSON.stringify(normalizePromptTemplateDraftForCompare(current)) !==
    JSON.stringify(normalizePromptTemplateDraftForCompare(initial))
  );
}

export type ValidateTemplateDraftResult =
  | { ok: true }
  | { ok: false; errors: string[] };

/** バックエンド promptTemplates ルートと同値の上限（クライアント防衛） */
export const MAX_TITLE_LENGTH = 200;
export const MAX_DESCRIPTION_LENGTH = 2000;
export const MAX_VARIABLE_DESCRIPTION_LENGTH = 500;
export const MAX_PROMPT_LENGTH = 50_000;
export const MAX_DEFAULT_VALUE_LENGTH = 2000;

export function validateTemplateDraft(input: {
  title?: string;
  name?: string;
  body?: string;
  userPrompt?: string;
  description?: string;
  scope?: string;
  groupIds?: string[];
  variables?: PromptTemplateVariable[];
}): ValidateTemplateDraftResult {
  const errors: string[] = [];
  const title = (input.title ?? input.name ?? '').trim();
  if (!title) {
    errors.push('タイトルを入力してください');
  } else if (title.length > MAX_TITLE_LENGTH) {
    errors.push(`タイトルは${MAX_TITLE_LENGTH}文字以内にしてください`);
  }
  const body = resolveBody(input).trim();
  if (!body) {
    errors.push('本文を入力してください');
  }
  if (body.length > MAX_PROMPT_LENGTH) {
    errors.push(`本文は${MAX_PROMPT_LENGTH}文字以内にしてください`);
  }
  const description = (input.description ?? '').trim();
  if (description.length > MAX_DESCRIPTION_LENGTH) {
    errors.push(`説明は${MAX_DESCRIPTION_LENGTH}文字以内にしてください`);
  }
  if (input.scope === 'group' && (!Array.isArray(input.groupIds) || input.groupIds.length === 0)) {
    errors.push('グループ公開にはグループの選択が必要です');
  }
  if (Array.isArray(input.variables)) {
    for (const v of input.variables) {
      if (!v.key || !isValidVariableKey(v.key)) {
        errors.push('変数名に使える文字を確認してください');
        break;
      }
      const varDesc = typeof v.description === 'string' ? v.description.trim() : '';
      if (varDesc.length > MAX_VARIABLE_DESCRIPTION_LENGTH) {
        errors.push(`変数の説明は${MAX_VARIABLE_DESCRIPTION_LENGTH}文字以内にしてください`);
        break;
      }
      const defaultValue = typeof v.defaultValue === 'string' ? v.defaultValue.trim() : '';
      if (defaultValue.length > MAX_DEFAULT_VALUE_LENGTH) {
        errors.push(`変数の初期値は${MAX_DEFAULT_VALUE_LENGTH}文字以内にしてください`);
        break;
      }
    }
  }
  if (errors.length > 0) {
    return { ok: false, errors };
  }
  return { ok: true };
}

/** 適用前に変数入力が必要か（必須変数が本文側に1つでもある） */
export function templateNeedsVariableInput(template: {
  body?: string;
  userPrompt?: string;
  variables?: PromptTemplateVariable[];
}): boolean {
  const bodyKeys = new Set(extractVariablesFromTemplate(template));
  const defs = mergeVariableDefs(template);
  return defs.some((d) => d.required && bodyKeys.has(d.key));
}
