import { capSandboxLogs } from './sandboxJobLogByteBudget';

export function run(s: { chunks: { stream: 'stdout' | 'stderr'; bytes: number[] }[]; budget: number }) {
  return capSandboxLogs(s.chunks.map((chunk) => ({ ...chunk, bytes: Uint8Array.from(chunk.bytes) })), s.budget);
}
