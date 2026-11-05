/** Cosmos のグループドキュメント由来。restrictedModels は API 定義に合わせた任意配列 */

export type GroupChatbotOptions = {
  allowedModels?: string[] | null;
  /** allowlist 時の意図的オフ（Admin 保存時 catalog − allowed） */
  restrictedModels?: string[] | null;
};

export type GroupRestrictionSource = {
  /** denylist モードのブロックリスト。allowlist 時は互換用（正本は Chatbot_Options.restrictedModels） */
  restrictedModels?: string[];
  Chatbot_Options?: GroupChatbotOptions | null;
  /** 円ベースの月次上限（未設定・0 以下は無制限扱い） */
  limitCost?: number | null;
} | null;

/** allowlist モードかどうか（配列なら空配列も含めて allowlist） */
export function isAllowedModelsMode(group: GroupRestrictionSource): boolean {
  if (!group?.Chatbot_Options) {
    return false;
  }
  return Array.isArray(group.Chatbot_Options.allowedModels);
}

/**
 * モデルがグループ制限により利用不可なら true。
 * Chatbot_Options.allowedModels が配列のときは allowlist（含まれなければ制限）。
 * それ以外は従来の restrictedModels denylist。
 */
export function groupRestrictsModel(group: GroupRestrictionSource, modelValue: string): boolean {
  if (!group) {
    return false;
  }
  const allowed = group.Chatbot_Options?.allowedModels;
  if (Array.isArray(allowed)) {
    return !allowed.includes(modelValue);
  }
  const list = group.restrictedModels;
  if (!Array.isArray(list)) {
    return false;
  }
  return list.includes(modelValue);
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
 * Chatbot_Options.restrictedModels を正本とし、未設定時はトップレベル（移行互換）へフォールバック。
 */
export function getIntentionalRestrictedModels(group: GroupRestrictionSource): string[] {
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
 * 未有効の新モデル（通知対象）: catalog − (allowed ∪ Options.restrictedModels)
 * Options.restrictedModels 未設定の allowlist は通知しない（initialize で seal される想定）
 */
export function listPendingAllowedModels(
  catalogValues: ReadonlyArray<string>,
  group: GroupRestrictionSource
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
  group: GroupRestrictionSource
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
