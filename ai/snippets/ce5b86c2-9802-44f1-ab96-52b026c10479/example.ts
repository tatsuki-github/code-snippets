import { diffMcpToolContracts } from './mcpToolContractDiff';

export function run(s: { old: Parameters<typeof diffMcpToolContracts>[0]; next: Parameters<typeof diffMcpToolContracts>[1] }) {
  return diffMcpToolContracts(s.old, s.next);
}
