import { indexCdaDocument } from './cdaDocumentIndex';

export function run(s: { xml: string }) {
  return indexCdaDocument(s.xml);
}
