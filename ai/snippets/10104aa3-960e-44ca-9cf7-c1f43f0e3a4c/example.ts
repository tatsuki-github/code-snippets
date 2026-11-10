import { planGrafanaAlertUpdates, type GrafanaNotification } from './grafanaAlertBatch';

export function run(payload: GrafanaNotification) {
  return planGrafanaAlertUpdates(payload);
}
