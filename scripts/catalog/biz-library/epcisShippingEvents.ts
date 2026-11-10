type EpcisEvent = {
  type: string; action?: string; bizStep?: string; eventID?: string; eventTime?: string;
  readPoint?: { id: string }; epcList?: string[];
};

export function collectEpcisShipping(events: readonly EpcisEvent[]) {
  const seen = new Map<string, { id: string; time: string; readPoint: string; epcs: string[] }>();
  for (const event of events) {
    if (event.type !== 'ObjectEvent' || event.action !== 'OBSERVE' ||
        !['shipping', 'urn:epcglobal:cbv:bizstep:shipping', 'https://ref.gs1.org/cbv/BizStep-shipping'].includes(event.bizStep ?? '')) continue;
    const id = event.eventID;
    const readPoint = event.readPoint?.id;
    const epcs = event.epcList;
    const time = Date.parse(event.eventTime ?? '');
    if (typeof id !== 'string' || !id || typeof readPoint !== 'string' || !readPoint ||
        !Array.isArray(epcs) || !epcs.length || epcs.some((epc) => typeof epc !== 'string' || !epc) ||
        !/(?:Z|[+-]\d{2}:\d{2})$/.test(event.eventTime ?? '') || !Number.isFinite(time)) throw new TypeError('Invalid EPCIS shipping event');
    const row = { id, time: new Date(time).toISOString(), readPoint, epcs: [...new Set(epcs)].sort() };
    const prior = seen.get(id);
    if (prior && JSON.stringify(prior) !== JSON.stringify(row)) throw new TypeError('Conflicting EPCIS eventID');
    seen.set(id, row);
  }
  return [...seen.values()];
}
