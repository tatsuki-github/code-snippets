import { triageAiDocumentFields } from './docAiFieldReview';

export function run(s: { rules: Parameters<typeof triageAiDocumentFields>[0]; ocr: Parameters<typeof triageAiDocumentFields>[1]; text: Parameters<typeof triageAiDocumentFields>[2] }) {
  return triageAiDocumentFields(s.rules, s.ocr, s.text);
}
