import { readFile } from 'node:fs/promises';
import { startTraceSpan } from './lib/traceContext';

async function run() {
  const [path, extra] = process.argv.slice(2);
  if (!path || extra !== undefined) throw new Error('使い方: npm start -- samples/scenario.json');
  const input = JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(await readFile(path)));
  const random = (length: number) => new Uint8Array(length).fill(length === 16 ? 0xab : 0xcd);
  return {
    trusted: startTraceSpan(input.traceparent, { trustIncoming: true, random }),
    external: startTraceSpan(input.traceparent, { trustIncoming: false, random }),
  };
}

run().then((result) => {
  process.stdout.write(JSON.stringify(result, null, 2) + '\n');
}).catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : String(error));
  process.exitCode = 1;
});
