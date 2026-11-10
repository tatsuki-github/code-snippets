import { inspectOaiHarvestPage } from './oaiPmhHarvest';

export function run(s: { xml: string }) {
  return inspectOaiHarvestPage(s.xml, 'https://archive.example/oai');
}
