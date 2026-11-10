import { authorizeAgentFetch } from './agentFetchRoute';

export function run(s: { url: string }) {
  return { url: authorizeAgentFetch(s.url, [{ origin: 'https://docs.example', pathPrefix: '/public/' }]) };
}
