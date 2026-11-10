import { parseXml } from './xmlLite';

export function indexCdaDocument(text: string) {
  const ns = 'urn:hl7-org:v3';
  const root = parseXml(text, { strictNamespaces: true });
  if (root.ns !== ns || root.name !== 'ClinicalDocument') throw new SyntaxError('Expected CDA ClinicalDocument');
  function single(name: string) {
    const matches = root.children.filter((node) => node.ns === ns && node.name === name);
    if (matches.length !== 1) throw new SyntaxError('Expected one CDA ' + name);
    return matches[0].attrs;
  }
  const { root: idRoot, extension } = single('id');
  const { code, codeSystem } = single('code');
  const { value: effectiveTime } = single('effectiveTime');
  if (!idRoot || !code || !codeSystem || !effectiveTime ||
      !/^(?:\d{4}(?:\d{2}){0,5}|\d{14}\.\d+)(?:[+-]\d{4})?$/.test(effectiveTime)) {
    throw new SyntaxError('Invalid CDA document metadata');
  }
  return { id: { root: idRoot, extension: extension ?? null }, code, codeSystem, effectiveTime };
}
