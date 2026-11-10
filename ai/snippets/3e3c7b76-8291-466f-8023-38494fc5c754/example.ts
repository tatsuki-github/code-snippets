import { planEtagRevalidation } from './httpEtagCache';

export function run(s: { etag: string; headers: string[] }) {
  return s.headers.map((header) => planEtagRevalidation('GET', s.etag, header));
}
