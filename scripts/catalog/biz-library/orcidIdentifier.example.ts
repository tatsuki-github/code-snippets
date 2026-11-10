import { normalizeOrcid } from './orcidIdentifier';

export function run(s: { ids: string[] }) {
  return s.ids.map(normalizeOrcid);
}
