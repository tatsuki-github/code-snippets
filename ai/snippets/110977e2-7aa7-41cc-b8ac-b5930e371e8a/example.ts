import { readCapAlertRevision } from './capAlertRevision';

export function run(s: { xml: string }) {
  return readCapAlertRevision(s.xml, 'Test');
}
