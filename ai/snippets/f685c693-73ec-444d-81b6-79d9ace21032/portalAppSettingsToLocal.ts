/**
 * Azure Portal / az CLI のアプリ設定 JSON を local.settings.json 形式へ変換する。
 *
 * 受け付ける入力:
 * 1. Portal「高度な編集」配列: [{ name, value, slotSetting? }, ...]
 * 2. フラットなキー=値オブジェクト: { WORKSPACES: "...", BLOB: "..." }
 * 3. 既に local.settings.json 形: { IsEncrypted?, Values, Host? }
 */

export type PortalAppSettingEntry = {
  name?: string;
  value?: string | number | boolean | null;
  slotSetting?: boolean;
};

export type LocalSettingsJson = {
  IsEncrypted: boolean;
  Values: Record<string, string>;
  Host?: {
    CORS?: string;
    CORSCredentials?: boolean;
    [key: string]: unknown;
  };
};

export type ConvertOptions = {
  /** 既存 local.settings.json（Host / 既存 Values のマージ用） */
  existing?: LocalSettingsJson | null;
  /** true のとき existing.Values を残し、入力で上書き */
  merge?: boolean;
  /** 未設定時に FUNCTIONS_WORKER_RUNTIME=node を補完（既定 true） */
  ensureWorkerRuntime?: boolean;
  /** Host が無いときに付ける既定 CORS */
  defaultCors?: string;
};

function toStringValue(value: unknown): string {
  if (value === null || value === undefined) {
    return '';
  }
  if (typeof value === 'string') {
    return value;
  }
  if (typeof value === 'number' || typeof value === 'boolean') {
    return String(value);
  }
  return JSON.stringify(value);
}

function isPortalArray(input: unknown): input is PortalAppSettingEntry[] {
  return (
    Array.isArray(input) &&
    input.every(
      (item) =>
        item != null &&
        typeof item === 'object' &&
        !Array.isArray(item) &&
        ('name' in item || 'value' in item)
    )
  );
}

function isLocalSettingsShape(input: unknown): input is LocalSettingsJson {
  return (
    input != null &&
    typeof input === 'object' &&
    !Array.isArray(input) &&
    'Values' in input &&
    typeof (input as LocalSettingsJson).Values === 'object' &&
    (input as LocalSettingsJson).Values != null &&
    !Array.isArray((input as LocalSettingsJson).Values)
  );
}

function valuesFromPortalArray(
  entries: PortalAppSettingEntry[]
): Record<string, string> {
  const values: Record<string, string> = {};
  for (const entry of entries) {
    const name = typeof entry.name === 'string' ? entry.name.trim() : '';
    if (!name) {
      continue;
    }
    values[name] = toStringValue(entry.value);
  }
  return values;
}

function valuesFromFlatObject(
  input: Record<string, unknown>
): Record<string, string> {
  const values: Record<string, string> = {};
  for (const [key, value] of Object.entries(input)) {
    if (key === 'IsEncrypted' || key === 'Values' || key === 'Host') {
      continue;
    }
    values[key] = toStringValue(value);
  }
  return values;
}

/**
 * Portal / az / flat JSON を local.settings.json オブジェクトへ変換する。
 */
export function convertPortalAppSettingsToLocalSettings(
  input: unknown,
  options: ConvertOptions = {}
): LocalSettingsJson {
  const {
    existing = null,
    merge = false,
    ensureWorkerRuntime = true,
    defaultCors = 'http://localhost:3000',
  } = options;

  let incomingValues: Record<string, string>;
  let inputHost: LocalSettingsJson['Host'] | undefined;
  let inputIsEncrypted: boolean | undefined;

  if (isPortalArray(input)) {
    incomingValues = valuesFromPortalArray(input);
  } else if (isLocalSettingsShape(input)) {
    incomingValues = Object.fromEntries(
      Object.entries(input.Values).map(([k, v]) => [k, toStringValue(v)])
    );
    inputHost = input.Host;
    inputIsEncrypted = input.IsEncrypted;
  } else if (input != null && typeof input === 'object' && !Array.isArray(input)) {
    incomingValues = valuesFromFlatObject(input as Record<string, unknown>);
  } else {
    throw new Error(
      'Unsupported input: expected Portal settings array, flat object, or local.settings.json shape'
    );
  }

  const baseValues =
    merge && existing?.Values
      ? { ...existing.Values }
      : ({} as Record<string, string>);

  const values: Record<string, string> = {
    ...baseValues,
    ...incomingValues,
  };

  if (ensureWorkerRuntime && !values.FUNCTIONS_WORKER_RUNTIME) {
    values.FUNCTIONS_WORKER_RUNTIME = 'node';
  }

  const host =
    existing?.Host ??
    inputHost ??
    ({
      CORS: defaultCors,
      CORSCredentials: true,
    } as LocalSettingsJson['Host']);

  return {
    IsEncrypted: existing?.IsEncrypted ?? inputIsEncrypted ?? false,
    Values: values,
    Host: host,
  };
}
