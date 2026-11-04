/** UUID v1–v5（ハイフン付き）。Cosmos `RegexMatch` も同じ文字クラス */
export const SESSION_ID_COSMOS_REGEX =
  '(?i)^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$';

/** UUID v1–v5（ハイフン付き） */
const UUID_RE =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

export function isUuid(value: string): boolean {
  return typeof value === 'string' && UUID_RE.test(value);
}
