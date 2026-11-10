import { pickSandboxCleanup } from './sandboxScratchCleanupSelection';

export function run(s: { items: Parameters<typeof pickSandboxCleanup>[0]; controller: string; now: number; limit: number }) {
  return pickSandboxCleanup(s.items, s.controller, s.now, s.limit);
}
