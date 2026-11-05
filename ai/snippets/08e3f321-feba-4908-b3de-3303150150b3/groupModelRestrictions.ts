/**
 * グループの Chatbot モデル制限（FE）。backend groupModelRestrictions と同セマンティクス。
 */

export type GroupModelRestrictionSource = {
  restrictedModels?: string[];
  Chatbot_Options?: {
    allowedModels?: string[] | null;
    restrictedModels?: string[] | null;
  } | null;
} | null | undefined;

export function isAllowedModelsMode(group: GroupModelRestrictionSource): boolean {
  return Array.isArray(group?.Chatbot_Options?.allowedModels);
}

/** catalog − allowed（メニュー用の仮想拒否リスト） */
export function listDisallowedCatalogModels(
  catalogValues: ReadonlyArray<string>,
  allowedModels: ReadonlyArray<string>
): string[] {
  const allowedSet = new Set(allowedModels);
  return catalogValues.filter((v) => !allowedSet.has(v));
}

/**
 * allowlist 時の意図的オフ。
 * Chatbot_Options.restrictedModels を正本とし、未設定時はトップレベルへフォールバック。
 */
export function getIntentionalRestrictedModels(group: GroupModelRestrictionSource): string[] {
  if (!group || !isAllowedModelsMode(group)) {
    return [];
  }
  const nested = group.Chatbot_Options?.restrictedModels;
  if (Array.isArray(nested)) {
    return [...nested];
  }
  if (Array.isArray(group.restrictedModels)) {
    return [...group.restrictedModels];
  }
  return [];
}

/**
 * 未有効の新モデル: catalog − (allowed ∪ Options.restrictedModels)
 * Options.restricted 未設定時は通知しない
 */
export function listPendingAllowedModels(
  catalogValues: ReadonlyArray<string>,
  group: GroupModelRestrictionSource
): string[] {
  if (!group || !isAllowedModelsMode(group)) {
    return [];
  }
  const nestedRestricted = group.Chatbot_Options?.restrictedModels;
  if (!Array.isArray(nestedRestricted)) {
    return [];
  }
  const allowed = group.Chatbot_Options?.allowedModels;
  if (!Array.isArray(allowed)) {
    return [];
  }
  const decided = new Set([...allowed, ...nestedRestricted]);
  return catalogValues.filter((v) => !decided.has(v));
}

/**
 * allowlist モード: メニュー用 denylist = catalog − allowed（意図的オフ ∪ pending）。
 * denylist モード: トップレベル restrictedModels。
 */
export function toEffectiveRestrictedModels(
  catalogValues: ReadonlyArray<string>,
  group: GroupModelRestrictionSource
): string[] {
  if (!group) {
    return [];
  }
  if (isAllowedModelsMode(group)) {
    return listDisallowedCatalogModels(
      catalogValues,
      group.Chatbot_Options!.allowedModels as string[]
    );
  }
  return Array.isArray(group.restrictedModels) ? [...group.restrictedModels] : [];
}
