/**
 * allowlist の二分割（allowed / Chatbot_Options.restrictedModels）の seal・バックフィル補助（純関数）
 *
 * pending（未有効の新モデル）= catalog − (allowed ∪ Options.restrictedModels)
 * 作成・Admin 保存・バックフィルで両リストを当時のカタログで埋め、以降の増加分だけ通知する。
 */

export type AllowlistPartitionSource = {
  restrictedModels?: string[];
  Chatbot_Options?: {
    allowedModels?: string[] | null;
    restrictedModels?: string[] | null;
    [key: string]: unknown;
  } | null;
  [key: string]: unknown;
};

export function buildRestrictedComplement(
  catalogModelIds: ReadonlyArray<string>,
  allowedModels: ReadonlyArray<string>
): string[] {
  const allowedSet = new Set(allowedModels);
  return catalogModelIds.filter((id) => !allowedSet.has(id));
}

/** 旧 knownCatalogModels など通知専用フィールドを Options から落とす */
export function stripLegacyKnownCatalogModels(
  options: Record<string, unknown>
): Record<string, unknown> {
  const { knownCatalogModels: _removed, ...rest } = options;
  return rest;
}

export type AllowlistRestrictedPatch = {
  Chatbot_Options: Record<string, unknown> & {
    allowedModels: string[];
    restrictedModels: string[];
  };
  /** allowlist 移行後はトップレベル denylist を空にする */
  restrictedModels: string[];
};

/**
 * allowlist なのに Chatbot_Options.restrictedModels が未設定なら、
 * 現カタログで intentional オフを固定する（既存ギャップを「新モデル」通知にしない）。
 */
export function planOptionsRestrictedModelsSeal(
  group: AllowlistPartitionSource,
  catalogModelIds: ReadonlyArray<string>
): AllowlistRestrictedPatch | null {
  const allowed = group.Chatbot_Options?.allowedModels;
  if (!Array.isArray(allowed)) {
    return null;
  }
  if (Array.isArray(group.Chatbot_Options?.restrictedModels)) {
    return null;
  }
  const prevOptions =
    group.Chatbot_Options && typeof group.Chatbot_Options === 'object'
      ? stripLegacyKnownCatalogModels({ ...group.Chatbot_Options })
      : {};
  const intentional = buildRestrictedComplement(catalogModelIds, allowed);
  return {
    Chatbot_Options: {
      ...prevOptions,
      allowedModels: [...allowed],
      restrictedModels: intentional,
    },
    restrictedModels: [],
  };
}

/** バックフィル用: allowed + Options.restrictedModels 補集合 */
export function enrichBackfillWithOptionsRestricted(
  allowedModels: string[],
  catalogModelIds: ReadonlyArray<string>,
  prevOptions: Record<string, unknown>
): AllowlistRestrictedPatch {
  const intentional = buildRestrictedComplement(catalogModelIds, allowedModels);
  return {
    Chatbot_Options: {
      ...stripLegacyKnownCatalogModels(prevOptions),
      allowedModels,
      restrictedModels: intentional,
    },
    restrictedModels: [],
  };
}
