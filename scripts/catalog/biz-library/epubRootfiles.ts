import { parseXml } from './xmlLite';

export function locateEpubRootfiles(xml: string, archiveEntries: ReadonlySet<string>) {
  const ns = 'urn:oasis:names:tc:opendocument:xmlns:container';
  const root = parseXml(xml, { strictNamespaces: true });
  if (root.name !== 'container' || root.ns !== ns || root.attrs.version !== '1.0') throw new SyntaxError('Invalid EPUB container');
  const groups = root.children.filter((node) => node.name === 'rootfiles' && node.ns === ns);
  if (groups.length !== 1) throw new SyntaxError('Invalid EPUB rootfiles');
  const seen = new Set<string>();
  for (const node of groups[0].children) {
    if (node.name !== 'rootfile' || node.ns !== ns) continue;
    const raw = node.attrs['full-path'];
    if (!raw || node.attrs['media-type'] !== 'application/oebps-package+xml') throw new SyntaxError('Invalid EPUB rootfile');
    if (/%(?:2f|5c)/i.test(raw) || /[?#]/.test(raw)) throw new SyntaxError('Unsafe EPUB path');
    const path = decodeURIComponent(raw);
    if (/[%\\:\u0000-\u001f\u007f]/.test(path) || path.split('/').some((part) => !part || part === '.' || part === '..')) {
      throw new SyntaxError('Unsafe EPUB path');
    }
    if (!archiveEntries.has(path) || seen.has(path)) throw new SyntaxError('Missing or duplicate EPUB package');
    seen.add(path);
  }
  if (!seen.size) throw new SyntaxError('Missing EPUB package');
  return [...seen];
}
