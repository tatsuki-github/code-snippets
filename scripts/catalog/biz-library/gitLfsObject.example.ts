import { verifyGitLfsObject } from './gitLfsObject';

export function run(s: { pointer: string; text: string }) {
  return verifyGitLfsObject(s.pointer, [new TextEncoder().encode(s.text)]);
}
