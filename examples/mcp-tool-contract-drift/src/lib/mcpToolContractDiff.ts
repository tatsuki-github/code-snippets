import { hashOf } from './canonicalJson';

type Tool = { name: string; description?: string; inputSchema: Record<string, unknown>; outputSchema?: Record<string, unknown> };

export function diffMcpToolContracts(before: readonly Tool[], after: readonly Tool[]) {
  const index = (tools: readonly Tool[]) => {
    const out = new Map<string, string>();
    for (const tool of tools) {
      if (!/^[A-Za-z0-9_.-]{1,128}$/.test(tool.name) || out.has(tool.name) ||
          tool.inputSchema?.type !== 'object' ||
          (tool.outputSchema !== undefined && tool.outputSchema?.type !== 'object') ||
          (tool.description !== undefined && (typeof tool.description !== 'string' || tool.description.length > 16_000))) {
        throw new TypeError('Invalid MCP tool contract');
      }
      out.set(tool.name, hashOf({ description: tool.description ?? '', input: tool.inputSchema, output: tool.outputSchema ?? null }));
    }
    return out;
  };
  const old = index(before), next = index(after);
  return { added: [...next.keys()].filter((name) => !old.has(name)).sort(),
    removed: [...old.keys()].filter((name) => !next.has(name)).sort(),
    changed: [...next.keys()].filter((name) => old.has(name) && old.get(name) !== next.get(name)).sort() };
}
