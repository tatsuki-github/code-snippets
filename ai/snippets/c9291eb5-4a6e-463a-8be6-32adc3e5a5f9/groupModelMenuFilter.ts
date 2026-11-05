export type GroupMenuPolicySource = {
  restrictedModels?: unknown;
  Chatbot_Options?: { allowedModels?: unknown } | null;
};

type MenuLike = {
  value: string;
  category?: { type?: string };
};

/**
 * Allowlist-first (Chatbot_Options.allowedModels array), else top-level denylist.
 * Non-model menus are never filtered.
 */
export function filterMenusByGroupModelPolicy<T extends MenuLike>(
  menus: T[],
  group: GroupMenuPolicySource | null | undefined,
): T[] {
  if (!group) return menus;
  const allowed = group.Chatbot_Options?.allowedModels;
  if (Array.isArray(allowed)) {
    const allowedSet = new Set(allowed.map((v) => String(v)));
    return menus.filter((m) => m.category?.type !== 'model' || allowedSet.has(m.value));
  }
  const restricted = Array.isArray(group.restrictedModels) ? group.restrictedModels : [];
  const restrictedSet = new Set(restricted.map((v) => String(v)));
  return menus.filter((m) => m.category?.type !== 'model' || !restrictedSet.has(m.value));
}
