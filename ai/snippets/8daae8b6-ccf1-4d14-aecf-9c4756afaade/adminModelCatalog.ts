/**
 * Admin / Console model-management catalog filter.
 * Matches Chatbot Admin ModelList + pending bell (azure|bedrock chat + image),
 * excluding embeddings and non-chat model entries.
 */

export type MenuLike = {
  value?: string;
  tools?: string[] | null;
  category?: { type?: string; modelType?: string } | null;
};

export function isImageGenerationMenu(menu: MenuLike): boolean {
  return Array.isArray(menu.tools) && menu.tools.includes('image_generation');
}

export function isEmbeddingMenu(menu: MenuLike): boolean {
  return Array.isArray(menu.tools) && menu.tools.includes('embedding');
}

/**
 * True if this menu should appear in Console モデル管理 / allowlist seal catalog.
 * Same intent as Chatbot ModelList.normalizeMenuOption + image section.
 */
export function isAdminAllowlistCatalogMenu(menu: MenuLike): boolean {
  const id = String(menu.value || '').trim();
  if (!id || id === 'agent-chat') return false;
  if (menu.category?.type !== 'model') return false;
  if (isEmbeddingMenu(menu)) return false;

  const modelType = menu.category?.modelType;
  // Image models are azure/bedrock with image_generation tool — still allowed.
  if (modelType !== 'azure' && modelType !== 'bedrock') return false;
  return true;
}

export function catalogModelIdsFromMenus(menus: ReadonlyArray<MenuLike>): string[] {
  const ids: string[] = [];
  const seen = new Set<string>();
  for (const m of menus) {
    if (!isAdminAllowlistCatalogMenu(m)) continue;
    const id = String(m.value || '').trim();
    if (!id || seen.has(id)) continue;
    seen.add(id);
    ids.push(id);
  }
  return ids;
}
