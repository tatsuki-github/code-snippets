import { assembleA2ATextArtifact } from './a2aArtifactAssembly';

export function run(s: { parts: Parameters<typeof assembleA2ATextArtifact>[1] }) {
  return assembleA2ATextArtifact('report', s.parts);
}
