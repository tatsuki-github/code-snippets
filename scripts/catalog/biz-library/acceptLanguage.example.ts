import { selectAcceptLanguage } from './acceptLanguage';

export function run(s: { supported: string[]; headers: (string | null)[] }) {
  return s.headers.map((header) => selectAcceptLanguage(header, s.supported));
}
