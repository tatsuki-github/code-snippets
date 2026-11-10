import { planFhirBulkDownloads } from './fhirBulkManifest';

export function run(s: Parameters<typeof planFhirBulkDownloads>[0]) {
  const origins = new Set(['https://bulk.example']);
  return planFhirBulkDownloads(s, origins, origins);
}
