import { locateEpubRootfiles } from './epubRootfiles';

export function run(s: { xml: string; entries: string[] }) {
  return locateEpubRootfiles(s.xml, new Set(s.entries));
}
