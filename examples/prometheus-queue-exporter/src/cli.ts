import { readFile } from 'node:fs/promises';
import { formatPrometheusText, type MetricFamily } from './lib/prometheusText';

export function run(s: { metrics: MetricFamily[] }) {
  return { contentType: 'text/plain; version=0.0.4; charset=utf-8', text: formatPrometheusText(s.metrics) };
}

async function main() {
  const path = process.argv[2] ?? 'samples/scenario.json';
  const result = await run(JSON.parse(await readFile(path, 'utf8')));
  process.stdout.write(JSON.stringify(result, null, 2) + '\n');
}

main().catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : String(error));
  process.exitCode = 1;
});
