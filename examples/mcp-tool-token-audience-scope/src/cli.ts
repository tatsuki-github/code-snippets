import { readFile } from 'node:fs/promises';
import { authorizeMcpToolClaims } from './lib/mcpTokenBinding';

export function run(s: { claims: Parameters<typeof authorizeMcpToolClaims>[0]; scopes: string[] }) {
  return authorizeMcpToolClaims(s.claims, { issuer: 'https://login.example', resource: 'https://mcp.example/tools', scopes: s.scopes }, 10);
}

async function main() {
  const path = process.argv[2] ?? 'samples/scenario.json';
  const result = await run(JSON.parse(await readFile(path, 'utf8')));
  process.stdout.write(JSON.stringify(result, null, 2) + '\n');
}

main().catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : String(error));
  process.exitCode = 1;
});
