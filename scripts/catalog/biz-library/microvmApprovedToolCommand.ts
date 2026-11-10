type Tool = { id: string; bin: string; fixedArgs: string[] };
const idPattern = /^[a-z][a-z0-9_-]{0,63}$/;

export function chooseSandboxTool(tools: Tool[], request: { tool: string; artifact: string }) {
  if (!idPattern.test(request.artifact) || new Set(tools.map((tool) => tool.id)).size !== tools.length) {
    throw new Error('Invalid sandbox tool input');
  }
  const tool = tools.find(({ id }) => id === request.tool);
  if (!tool || !/^\/(?:[a-zA-Z0-9_-]+\/)*[a-zA-Z0-9_-]+$/.test(tool.bin)) throw new Error('Sandbox tool not approved');
  return { cmd: tool.bin, args: [...tool.fixedArgs, '/job/input/' + request.artifact], cwd: '/job', sudo: false };
}
