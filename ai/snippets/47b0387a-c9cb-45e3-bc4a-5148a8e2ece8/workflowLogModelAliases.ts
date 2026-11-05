/**
 * Canonical workflow_api_logs `modelName` for rollups (menu `value`, not displayName).
 * Keep in sync with narekomu-ai-agent-studio `backend/src/menus/catalog.ts` model entries.
 */
const MODEL_MENU_PAIRS: ReadonlyArray<readonly [value: string, displayName: string]> = [
  ['gpt-5.3-chat', 'GPT-5.3 chat'],
  ['gpt-5.4', 'GPT-5.4'],
  ['gpt-5.4-mini', 'GPT-5.4 mini'],
  ['gpt-5.4-nano', 'GPT-5.4 nano'],
  ['gpt-5.4-pro', 'GPT-5.4 pro'],
  ['gpt-5.2', 'GPT-5.2'],
  ['gpt-5.2-chat', 'GPT-5.2 chat'],
  ['gpt-5.1', 'GPT-5.1'],
  ['gpt-5.1-chat', 'GPT-5.1 chat'],
  ['gpt-5', 'GPT-5'],
  ['gpt-5-pro', 'GPT-5 pro'],
  ['gpt-5-chat', 'GPT-5 chat'],
  ['gpt-5-mini', 'GPT-5 mini'],
  ['gpt-5-nano', 'GPT-5 nano'],
  ['model-router', 'model router'],
  ['gpt-4.1', 'GPT-4.1'],
  ['gpt-4.1-mini', 'GPT-4.1 mini'],
  ['gpt-4.1-nano', 'GPT-4.1 nano'],
  ['gpt-4o', 'GPT-4o'],
  ['gpt-4o-mini', 'GPT-4o mini'],
  ['o4-mini', 'o4 mini'],
  ['o3', 'o3'],
  ['o3-mini', 'o3 mini'],
  ['o1', 'o1'],
  ['gpt-image-1.5', 'GPT-Image-1.5'],
  ['gpt-image-1', 'GPT-Image-1'],
  ['gpt-image-1-mini', 'GPT-Image-1 mini'],
  ['openai.gpt-oss-120b-1:0', 'gpt-oss-120b'],
  ['openai.gpt-oss-20b-1:0', 'gpt-oss-20b'],
  ['us.anthropic.claude-opus-4-6-v1', 'Claude Opus 4.6'],
  ['us.anthropic.claude-opus-4-1-20250805-v1:0', 'Claude Opus 4.1'],
  ['claude-opus-4', 'Claude Opus 4'],
  ['us.anthropic.claude-sonnet-4-6', 'Claude Sonnet 4.6'],
  ['us.anthropic.claude-sonnet-4-5-20250929-v1:0', 'Claude Sonnet 4.5'],
  ['claude-sonnet-4', 'Claude Sonnet 4'],
  ['claude37-sonnet', 'Claude 3.7 Sonnet'],
  ['claude35-sonnet-v2', 'Claude 3.5 Sonnet（v2）'],
  ['us.anthropic.claude-haiku-4-5-20251001-v1:0', 'Claude Haiku 4.5'],
  ['claude35-haiku', 'Claude 3.5 Haiku'],
  ['claude3-haiku', 'Claude 3 Haiku'],
  ['global.amazon.nova-2-lite-v1:0', 'Amazon Nova 2 Lite'],
  ['amazon-nova-pro-v1', 'Amazon Nova Pro'],
  ['amazon-nova-lite-v1', 'Amazon Nova Lite'],
  ['amazon-nova-micro-v1', 'Amazon Nova Micro'],
  ['llama-3-3-70b', 'Llama 3.3 70B '],
  ['llama3-2-90b-instruct', 'Llama 3.2 90B Instruct'],
  ['llama3-1-405b-instruct', 'Llama 3.1 405B Instruct'],
  ['amazon-nova-canvas', 'Amazon Nova Canvas'],
  ['text-embedding-3-large', 'text-embedding-3-large'],
  ['text-embedding-3-small', 'text-embedding-3-small'],
  // Legacy llm.controller display names still present in old logs
  ['gpt-4o-mini', 'GPT-4o-mini'],
];

const CANONICAL_MODEL_BY_LOWER = new Map<string, string>();

function registerAlias(canonical: string, alias: string): void {
  const c = canonical.trim();
  const a = alias.trim();
  if (!c || !a) return;
  CANONICAL_MODEL_BY_LOWER.set(a.toLowerCase(), c);
}

for (const [value, displayName] of MODEL_MENU_PAIRS) {
  registerAlias(value, value);
  registerAlias(value, displayName);
}

/**
 * Maps legacy log `modelName` (display label, casing variants) to menu `value` when known.
 */
export function canonicalWorkflowLogModelName(raw: string): string {
  const t = String(raw ?? '').trim();
  if (!t) return t;
  return CANONICAL_MODEL_BY_LOWER.get(t.toLowerCase()) ?? t;
}
