import { isPublicHttpsUrl } from './safeUrl';

function approvedHost(value: string) {
  const url = new URL(value);
  if (!isPublicHttpsUrl(value) || url.username || url.password || url.port || url.pathname !== '/' || url.search || url.hash ||
      !/^(?:[a-z0-9](?:[a-z0-9-]*[a-z0-9])?\.)+[a-z][a-z0-9-]+$/.test(url.hostname) ||
      !/^https:\/\/[a-z0-9.-]+\/?$/i.test(value)) throw new Error('Invalid sandbox egress host');
  return url.hostname;
}

export function sandboxEgressPolicy(requested: string[], approved: string[]) {
  const trusted = new Set(approved.map(approvedHost));
  const hosts = [...new Set(requested.map(approvedHost))].sort();
  if (hosts.some((host) => !trusted.has(host))) throw new Error('Sandbox egress host not approved');
  return hosts.length ? { allow: hosts } : 'deny-all';
}
