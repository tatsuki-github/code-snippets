import { collectGraphDriveDelta, type DriveDeltaPage } from './graphDriveDelta';

export function run(s: { initial: string; pages: Record<string, DriveDeltaPage> }) {
  return collectGraphDriveDelta(s.initial, async (url) => {
    const page = s.pages[url];
    if (!page) throw new Error('Unexpected fixture request');
    return page;
  });
}
