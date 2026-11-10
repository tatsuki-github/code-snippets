import { readFile } from 'node:fs/promises';
import { processSqsBatch, type SqsRecord } from './lib/sqsBatch';

async function run(path = process.argv[2] ?? 'samples/scenario.json') {
  const event = JSON.parse(await readFile(path, 'utf8')) as { Records: SqsRecord[] };
  async function simulate(mode: 'standard' | 'fifo') {
    const updatedCustomers: string[] = [];
    const response = await processSqsBatch(event, (record) => {
      const update = JSON.parse(record.body) as { customerId?: string };
      if (typeof update.customerId !== 'string' || !update.customerId.trim()) {
        throw new Error('customerId is required');
      }
      updatedCustomers.push(update.customerId);
    }, mode);
    return { updatedCustomers, ...response };
  }
  return { standard: await simulate('standard'), fifo: await simulate('fifo') };
}

run().then((result) => {
  process.stdout.write(JSON.stringify(result, null, 2) + '\n');
}).catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : String(error));
  process.exitCode = 1;
});
