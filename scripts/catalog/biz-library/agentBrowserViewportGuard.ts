type View = { tab: string; document: string; revision: number; width: number; height: number };

export function planAgentViewportClick(observed: View, current: View, point: { x: number; y: number }) {
  const { x, y } = point;
  if (!Number.isSafeInteger(x) || !Number.isSafeInteger(y) || x < 0 || y < 0 ||
      !Number.isSafeInteger(observed.width) || !Number.isSafeInteger(observed.height) ||
      x >= observed.width || y >= observed.height) throw new RangeError('Click outside viewport');
  if (!observed.tab || !observed.document || !Number.isSafeInteger(observed.revision)) throw new TypeError('Invalid observed viewport');
  if (observed.tab !== current.tab || observed.document !== current.document ||
      observed.revision !== current.revision || observed.width !== current.width || observed.height !== current.height) {
    return { state: 'refresh_required' };
  }
  return { state: 'ready', target: { tab: current.tab, revision: current.revision, x, y } };
}
