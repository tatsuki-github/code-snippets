import { selectA2ASkillEndpoint } from './a2aSkillEndpoint';

export function run(s: { card: Parameters<typeof selectA2ASkillEndpoint>[0] }) {
  return { url: selectA2ASkillEndpoint(s.card, { agent: 'docs', skill: 'extract', binding: 'JSONRPC', origins: new Set(['https://agents.example']) }) };
}
