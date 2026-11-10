import { parseXml, type XmlNode } from './xmlLite';

export function inspectOaiHarvestPage(xml: string, endpoint: string) {
  const ns = 'http://www.openarchives.org/OAI/2.0/';
  const root = parseXml(xml, { strictNamespaces: true, preserveText: true });
  const children = (node: XmlNode, name: string) => node.children.filter((child) => child.ns === ns && child.name === name);
  if (root.name !== 'OAI-PMH' || root.ns !== ns || children(root, 'error').length) throw new SyntaxError('Invalid or failed OAI-PMH response');
  const lists = children(root, 'ListRecords');
  if (lists.length !== 1) throw new SyntaxError('Expected one OAI-PMH ListRecords');
  const tokens = children(lists[0], 'resumptionToken');
  if (tokens.length > 1 || tokens.some((token) => token.children.length)) throw new SyntaxError('Invalid OAI-PMH resumptionToken');
  const seen = new Set<string>();
  const records = children(lists[0], 'record').map((record) => {
    const headers = children(record, 'header');
    if (headers.length !== 1) throw new SyntaxError('Expected one OAI-PMH header');
    const header = headers[0];
    const ids = children(header, 'identifier');
    const dates = children(header, 'datestamp');
    const id = ids[0]?.text.trim();
    const datestamp = dates[0]?.text.trim();
    const deleted = header.attrs.status === 'deleted';
    if (ids.length !== 1 || dates.length !== 1 || !id || seen.has(id) || !datestamp ||
        !/^\d{4}-\d{2}-\d{2}(?:T\d{2}:\d{2}:\d{2}Z)?$/.test(datestamp) ||
        (header.attrs.status !== undefined && !deleted) || children(record, 'metadata').length !== (deleted ? 0 : 1)) {
      throw new SyntaxError('Invalid OAI-PMH record');
    }
    seen.add(id);
    return { id, datestamp, deleted };
  });
  const base = new URL(endpoint);
  if (base.protocol !== 'https:' || base.username || base.password || /[?#]/.test(endpoint)) {
    throw new TypeError('Invalid OAI-PMH endpoint');
  }
  const token = tokens[0]?.text || null;
  if (token) base.search = new URLSearchParams({ verb: 'ListRecords', resumptionToken: token }).toString();
  return { records, token, nextUrl: token ? base.href : null };
}
