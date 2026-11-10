import { selectAgentArtifactExport } from './agentArtifactExport';

export function run(s: { files: Parameters<typeof selectAgentArtifactExport>[0]; max: number }) {
  return selectAgentArtifactExport(s.files, 'output', s.max, new Set(['text/plain']));
}
