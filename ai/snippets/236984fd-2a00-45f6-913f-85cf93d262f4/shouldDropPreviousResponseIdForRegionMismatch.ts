export type MenuRegionSource = {
  value: string;
  category?: { region?: string };
};

function asNonEmptyRegion(value: unknown): string | undefined {
  if (typeof value !== 'string') return undefined;
  const trimmed = value.trim();
  return trimmed ? trimmed : undefined;
}

function asNonEmptyModel(value: unknown): string | undefined {
  if (typeof value !== 'string') return undefined;
  const trimmed = value.trim();
  return trimmed ? trimmed : undefined;
}

export function getMenuRegion(
  menus: ReadonlyArray<MenuRegionSource>,
  model: string | undefined | null,
): string | undefined {
  if (!model || typeof model !== 'string') return undefined;
  const menu = menus.find((m) => m.value === model);
  return asNonEmptyRegion(menu?.category?.region);
}

/**
 * 直前 responseId を別リージョンのエンドポイントへ送ると Azure が
 * "Previous response ... not found" を返すため破棄する。
 *
 * - 両 region が分かる → 不一致なら drop
 * - 直前 region 不明だがモデルが違い、今回 region が分かる → drop（誤送防止）
 * - 直前モデル自体が不明で previous_response_id がある → drop（履歴再構築を優先）
 */
export function shouldDropPreviousResponseIdForRegionMismatch(options: {
  previousModel?: string | null;
  currentModel?: string | null;
  menus: ReadonlyArray<MenuRegionSource>;
  /** true のとき、直前モデル不明でも drop（previous_response_id 誤送防止） */
  hasPreviousResponseId?: boolean;
}): boolean {
  const previousRegion = getMenuRegion(options.menus, options.previousModel);
  const currentRegion = getMenuRegion(options.menus, options.currentModel);
  if (!currentRegion) return false;
  if (previousRegion) {
    return previousRegion !== currentRegion;
  }
  const previousModel = asNonEmptyModel(options.previousModel);
  const currentModel = asNonEmptyModel(options.currentModel);
  if (previousModel && currentModel && previousModel !== currentModel) {
    return true;
  }
  if (options.hasPreviousResponseId && !previousModel) {
    return true;
  }
  return false;
}

/** responseId を持つ側の履歴ターンから model を取る（latest 優先）。 */
export function resolvePreviousResponseOwnerModel(options: {
  latest?: { responseId?: string; model?: string } | null;
  previous?: { responseId?: string; model?: string } | null;
}): string | undefined {
  const modelOf = (turn?: { model?: string } | null): string | undefined =>
    asNonEmptyModel(turn?.model);
  const pickWithResponseId = (
    turn?: { responseId?: string; model?: string } | null,
  ): string | undefined => {
    if (!turn?.responseId) return undefined;
    return modelOf(turn);
  };
  const fromLatest = pickWithResponseId(options.latest);
  if (fromLatest) return fromLatest;
  const fromPrevious = pickWithResponseId(options.previous);
  if (fromPrevious) return fromPrevious;
  // responseId 側に model が無い（永続化漏れ等）とき、同一ペアの他方 model を使う
  if (options.latest?.responseId) {
    return modelOf(options.previous) ?? modelOf(options.latest);
  }
  if (options.previous?.responseId) {
    return modelOf(options.latest) ?? modelOf(options.previous);
  }
  return undefined;
}
