export type GrafanaNotification = {
  orgId: number; truncatedAlerts: number;
  alerts: { fingerprint: string; status: 'firing' | 'resolved'; startsAt: string; endsAt?: string }[];
};

export function planGrafanaAlertUpdates(payload: GrafanaNotification) {
  const { orgId, truncatedAlerts, alerts } = payload;
  if (!Number.isSafeInteger(orgId) || orgId < 1 || !Number.isSafeInteger(truncatedAlerts) || truncatedAlerts < 0 || !Array.isArray(alerts)) {
    throw new TypeError('Invalid Grafana notification');
  }
  const events = new Map<string, { key: string; fingerprint: string; status: 'firing' | 'resolved'; at: string }>();
  for (const { fingerprint, status, startsAt, endsAt } of alerts) {
    const start = Date.parse(startsAt);
    const time = status === 'resolved' ? Date.parse(endsAt ?? '') : start;
    if (typeof fingerprint !== 'string' || !fingerprint || (status !== 'firing' && status !== 'resolved') ||
        !Number.isFinite(start) || !Number.isFinite(time) || time < start) throw new TypeError('Invalid Grafana alert');
    const key = JSON.stringify([orgId, fingerprint, startsAt, status, status === 'resolved' ? endsAt : null]);
    events.set(key, { key, fingerprint, status, at: new Date(time).toISOString() });
  }
  return { events: [...events.values()], truncated: truncatedAlerts, complete: truncatedAlerts === 0 };
}
