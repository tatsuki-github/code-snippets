import { maskPii } from './piiMask';

export function prepareChatMask(text: string, namespace: string) {
  if (typeof text !== 'string' || text.length > 20_000) throw new TypeError('Invalid text for chat mask');
  const masked = maskPii(text, undefined, { namespace });
  return { text: masked.text, issued: masked.entries.map(({ placeholder }) => placeholder) };
}

export function validateChatMaskReferences(output: string, issued: readonly string[]) {
  if (typeof output !== 'string' || output.length > 20_000) throw new TypeError('Invalid masked output');
  const known = new Set(issued);
  for (const match of output.matchAll(/\[[A-Za-z0-9]{8,32}:(?:EMAIL|PHONE|CARD|MYNUMBER)_[0-9]+\]/g)) {
    if (!known.has(match[0])) throw new TypeError('Unknown masked output reference');
  }
  return output;
}
