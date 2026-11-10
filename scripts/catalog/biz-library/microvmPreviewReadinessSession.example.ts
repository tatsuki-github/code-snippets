import { sandboxPreviewReady } from './microvmPreviewReadinessSession';

export function run(s: { session: string; probes: Parameters<typeof sandboxPreviewReady>[1]; count: number }) {
  return sandboxPreviewReady(s.session, s.probes, s.count);
}
