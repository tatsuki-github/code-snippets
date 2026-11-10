import { parseXml } from './xmlLite';

export function readCapAlertRevision(xml: string, status: 'Actual' | 'Exercise' | 'System' | 'Test' | 'Draft') {
  const ns = 'urn:oasis:names:tc:emergency:cap:1.2';
  const root = parseXml(xml, { strictNamespaces: true });
  if (root.name !== 'alert' || root.ns !== ns) throw new SyntaxError('Invalid CAP alert');
  function field(name: string, required = true) {
    const found = root.children.filter((node) => node.ns === ns && node.name === name);
    if (found.length > 1 || (required && !found[0]?.text)) throw new SyntaxError('Invalid CAP ' + name);
    return found[0]?.text ?? '';
  }
  const key = (sender: string, identifier: string, sent: string) => {
    if (!sender || !identifier || /[\s,]/.test(sender + identifier) ||
        !/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}[+-]\d{2}:\d{2}$/.test(sent) ||
        sent.endsWith('+00:00') || !Number.isFinite(Date.parse(sent))) throw new SyntaxError('Invalid CAP reference identity');
    return { sender, identifier, sent };
  };
  const alert = key(field('sender'), field('identifier'), field('sent'));
  if (field('status') !== status) throw new SyntaxError('CAP status mismatch');
  const type = field('msgType');
  const scope = field('scope');
  if (!['Alert', 'Update', 'Cancel'].includes(type) || !['Public', 'Restricted', 'Private'].includes(scope)) {
    throw new SyntaxError('Unsupported CAP message type or scope');
  }
  const raw = field('references', type !== 'Alert');
  const references = raw ? raw.split(/\s+/).map((reference) => {
    const parts = reference.split(',');
    if (parts.length !== 3) throw new SyntaxError('Invalid CAP reference');
    return key(parts[0], parts[1], parts[2]);
  }) : [];
  return { alert, type, scope, status, references };
}
