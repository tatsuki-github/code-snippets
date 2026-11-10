import { authorizeMcpToolClaims } from './mcpTokenBinding';

export function run(s: { claims: Parameters<typeof authorizeMcpToolClaims>[0]; scopes: string[] }) {
  return authorizeMcpToolClaims(s.claims, { issuer: 'https://login.example', resource: 'https://mcp.example/tools', scopes: s.scopes }, 10);
}
