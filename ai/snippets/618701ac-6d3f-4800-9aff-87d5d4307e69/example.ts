import { prepareChatMask, validateChatMaskReferences } from './chatMaskReferences';

export function run(s: { text: string; response: string }) {
  const masked = prepareChatMask(s.text, 'FixtureA1');
  return { modelInput: masked.text, displayed: validateChatMaskReferences(s.response, masked.issued) };
}
