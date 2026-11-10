import { applyJsonMergePatch, type JsonValue } from './jsonMergePatch';

export function run(s: { current: JsonValue; patch: JsonValue }) {
  return { updated: applyJsonMergePatch(s.current, s.patch), original: s.current };
}
