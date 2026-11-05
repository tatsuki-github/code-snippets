/** Personal bookmarks per group (chatbot: sessions, agents, and prompt templates). */

export type FavoriteGroupEntry = {
  groupId: string;
  sessionIds: string[];
  agentIds: string[];
  templateIds: string[];
};

export type FavoritesByGroupLegacy = Record<
  string,
  { sessionIds?: string[]; agentIds?: string[]; templateIds?: string[] } | string[]
>;

export type UserFavoritesDoc = {
  favorites?: FavoriteGroupEntry[];
  favoritesByGroup?: FavoritesByGroupLegacy;
};

export const MAX_BOOKMARKED_SESSIONS_HYDRATE = 100;

export function uniqueStrings(values: string[]): string[] {
  return Array.from(new Set(values));
}

/** Cosmos users / JWT / groups.members で email 突合するときの正規化 */
export function normalizeUserEmail(email: string): string {
  return email.trim().toLowerCase();
}

function normalizeIdList(raw: unknown): string[] {
  if (!Array.isArray(raw)) return [];
  return uniqueStrings(raw.filter((id): id is string => typeof id === 'string'));
}

export function normalizeFavoritesArray(raw: unknown): FavoriteGroupEntry[] {
  if (!Array.isArray(raw)) return [];
  const out: FavoriteGroupEntry[] = [];
  for (const e of raw) {
    if (!e || typeof e !== 'object') continue;
    const groupId = (e as FavoriteGroupEntry).groupId;
    if (typeof groupId !== 'string') continue;
    const sessionIdsRaw = (e as FavoriteGroupEntry).sessionIds;
    const agentIdsRaw = (e as FavoriteGroupEntry).agentIds;
    // 欠損リストは []。不正型のみスキップ（旧ドキュメント破壊を防ぐ）
    if (sessionIdsRaw !== undefined && !Array.isArray(sessionIdsRaw)) continue;
    if (agentIdsRaw !== undefined && !Array.isArray(agentIdsRaw)) continue;
    out.push({
      groupId,
      sessionIds: normalizeIdList(sessionIdsRaw),
      agentIds: normalizeIdList(agentIdsRaw),
      templateIds: normalizeIdList((e as FavoriteGroupEntry).templateIds),
    });
  }
  return out;
}

function favoritesFromLegacyMap(map: FavoritesByGroupLegacy): FavoriteGroupEntry[] {
  return Object.entries(map).map(([groupId, value]) => {
    if (Array.isArray(value)) {
      return {
        groupId,
        sessionIds: uniqueStrings(value.filter((id): id is string => typeof id === 'string')),
        agentIds: [],
        templateIds: [],
      };
    }
    return {
      groupId,
      sessionIds: normalizeIdList(value?.sessionIds),
      agentIds: normalizeIdList(value?.agentIds),
      templateIds: normalizeIdList(value?.templateIds),
    };
  });
}

export function getFavoritesNormalized(user: UserFavoritesDoc): FavoriteGroupEntry[] {
  const fromNew = normalizeFavoritesArray(user.favorites);
  if (fromNew.length > 0) return fromNew;
  const legacy = user.favoritesByGroup;
  if (legacy && typeof legacy === 'object' && !Array.isArray(legacy)) {
    return favoritesFromLegacyMap(legacy);
  }
  return [];
}

/**
 * 新形式 favorites とレガシー favoritesByGroup をグループ単位でマージする。
 * scrub / 移行書き戻し時に、片方だけ見て他方の session/agent を消さないために使う。
 */
export function mergeFavoritesWithLegacy(user: UserFavoritesDoc): FavoriteGroupEntry[] {
  const fromNew = normalizeFavoritesArray(user.favorites);
  const legacy = user.favoritesByGroup;
  const fromLegacy =
    legacy && typeof legacy === 'object' && !Array.isArray(legacy)
      ? favoritesFromLegacyMap(legacy)
      : [];
  if (fromLegacy.length === 0) return fromNew;
  if (fromNew.length === 0) return fromLegacy;

  const byGroup = new Map<string, FavoriteGroupEntry>();
  for (const entry of [...fromNew, ...fromLegacy]) {
    const prev = byGroup.get(entry.groupId);
    if (!prev) {
      byGroup.set(entry.groupId, { ...entry });
      continue;
    }
    byGroup.set(entry.groupId, {
      groupId: entry.groupId,
      sessionIds: uniqueStrings([...prev.sessionIds, ...entry.sessionIds]),
      agentIds: uniqueStrings([...prev.agentIds, ...entry.agentIds]),
      templateIds: uniqueStrings([...prev.templateIds, ...entry.templateIds]),
    });
  }
  return Array.from(byGroup.values());
}

export function getFavoritesForGroup(
  favorites: FavoriteGroupEntry[],
  groupId: string,
): { sessionIds: string[]; agentIds: string[]; templateIds: string[] } {
  const e = favorites.find((f) => f.groupId === groupId);
  return {
    sessionIds: e?.sessionIds ?? [],
    agentIds: e?.agentIds ?? [],
    templateIds: e?.templateIds ?? [],
  };
}

function setFavoritesForGroup(
  favorites: FavoriteGroupEntry[],
  groupId: string,
  sessionIds: string[],
  agentIds: string[],
  templateIds: string[],
): FavoriteGroupEntry[] {
  const idx = favorites.findIndex((f) => f.groupId === groupId);
  const next = [...favorites];
  if (sessionIds.length === 0 && agentIds.length === 0 && templateIds.length === 0) {
    if (idx >= 0) next.splice(idx, 1);
    return next;
  }
  const entry: FavoriteGroupEntry = { groupId, sessionIds, agentIds, templateIds };
  if (idx >= 0) next[idx] = entry;
  else next.push(entry);
  return next;
}

export type BookmarkKind = 'session' | 'agent' | 'template';

export function computeNextFavorite(
  favorites: FavoriteGroupEntry[],
  groupId: string,
  kind: BookmarkKind,
  id: string,
  favorite: boolean,
): { next: FavoriteGroupEntry[]; changed: boolean } {
  const current = getFavoritesForGroup(favorites, groupId);
  const list =
    kind === 'session' ? current.sessionIds : kind === 'agent' ? current.agentIds : current.templateIds;
  const has = list.includes(id);
  const shouldChange = favorite ? !has : has;
  if (!shouldChange) return { next: favorites, changed: false };

  const nextSessionIds =
    kind === 'session'
      ? favorite
        ? uniqueStrings([...current.sessionIds, id])
        : current.sessionIds.filter((sid) => sid !== id)
      : current.sessionIds;
  const nextAgentIds =
    kind === 'agent'
      ? favorite
        ? uniqueStrings([...current.agentIds, id])
        : current.agentIds.filter((aid) => aid !== id)
      : current.agentIds;
  const nextTemplateIds =
    kind === 'template'
      ? favorite
        ? uniqueStrings([...current.templateIds, id])
        : current.templateIds.filter((tid) => tid !== id)
      : current.templateIds;

  return {
    next: setFavoritesForGroup(favorites, groupId, nextSessionIds, nextAgentIds, nextTemplateIds),
    changed: true,
  };
}

export function stripLegacyFavoritesFields(user: UserFavoritesDoc): void {
  delete user.favoritesByGroup;
}

/** いずれかのグループに当該 templateId があれば true（ユーザー単位のお気に入り判定） */
export function userHasTemplateFavorite(
  favorites: FavoriteGroupEntry[],
  templateId: string,
): boolean {
  return favorites.some((e) => e.templateIds.includes(templateId));
}

/**
 * テンプレ favoritesCount 用の差分（ユーザー単位）。
 * グループ横断で「持っている / 持っていない」が変わったときだけ ±1。
 */
export function templateFavoritesCountDelta(
  before: FavoriteGroupEntry[],
  after: FavoriteGroupEntry[],
  templateId: string,
): number {
  const had = userHasTemplateFavorite(before, templateId) ? 1 : 0;
  const has = userHasTemplateFavorite(after, templateId) ? 1 : 0;
  return has - had;
}

/** テンプレート削除後に users.favorites から orphan な templateId を除去する */
export function removeTemplateIdFromFavorites(
  favorites: FavoriteGroupEntry[],
  templateId: string,
): { next: FavoriteGroupEntry[]; changed: boolean } {
  let changed = false;
  const next = favorites.map((entry) => {
    if (!entry.templateIds.includes(templateId)) return entry;
    changed = true;
    return {
      ...entry,
      templateIds: entry.templateIds.filter((tid) => tid !== templateId),
    };
  });
  return changed ? { next, changed: true } : { next: favorites, changed: false };
}

/**
 * 指定 groupIds のエントリからのみ templateId を除去する（groupIds 縮小時の scrub 用）。
 * 空になったエントリは削除する。
 */
export function removeTemplateIdFromFavoritesInGroups(
  favorites: FavoriteGroupEntry[],
  templateId: string,
  groupIds: readonly string[],
): { next: FavoriteGroupEntry[]; changed: boolean } {
  if (groupIds.length === 0) {
    return { next: favorites, changed: false };
  }
  const removeSet = new Set(groupIds);
  let changed = false;
  const next: FavoriteGroupEntry[] = [];
  for (const entry of favorites) {
    if (!removeSet.has(entry.groupId) || !entry.templateIds.includes(templateId)) {
      next.push(entry);
      continue;
    }
    changed = true;
    const templateIds = entry.templateIds.filter((tid) => tid !== templateId);
    if (templateIds.length === 0 && entry.sessionIds.length === 0 && entry.agentIds.length === 0) {
      continue;
    }
    next.push({ ...entry, templateIds });
  }
  return changed ? { next, changed: true } : { next: favorites, changed: false };
}
