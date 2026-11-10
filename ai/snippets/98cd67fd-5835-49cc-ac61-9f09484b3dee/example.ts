import { chooseSandboxTool } from './microvmApprovedToolCommand';

export function run(s: { tools: Parameters<typeof chooseSandboxTool>[0]; request: Parameters<typeof chooseSandboxTool>[1] }) {
  return chooseSandboxTool(s.tools, s.request);
}
