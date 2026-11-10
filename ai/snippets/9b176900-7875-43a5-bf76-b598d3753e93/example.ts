import { checkFhirTransactionLinks } from './fhirTransactionLinks';

export function run(s: Parameters<typeof checkFhirTransactionLinks>[0]) {
  return checkFhirTransactionLinks(s);
}
