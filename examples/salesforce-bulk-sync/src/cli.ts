import { readFile } from 'node:fs/promises';
import { submitBulkUpsert } from './lib/salesforceBulkUpsert';

async function run() {
  const [path, extra] = process.argv.slice(2);
  if (!path || extra !== undefined) throw new Error('使い方: npm start -- samples/scenario.json');
  const input = JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(await readFile(path)));
  const calls: { method: string; path: string; body: string }[] = [];
  const result = await submitBulkUpsert(input, {
    instanceOrigin: 'https://fixture.my.salesforce.com', apiVersion: 'v66.0', accessToken: 'fixture-token',
    fetchImpl: async (resource, request) => {
      if (typeof resource !== 'string' || !request?.method || typeof request.body !== 'string') throw new Error('invalid request');
      const url = new URL(resource);
      if (url.origin !== 'https://fixture.my.salesforce.com' || request.redirect !== 'error'
        || new Headers(request.headers).get('authorization') !== 'Bearer fixture-token') throw new Error('unexpected Salesforce target');
      calls.push({ method: request.method, path: url.pathname, body: request.body });
      if (request.method === 'POST') return Response.json({ id: '750000000000000AAA' }, { status: 201 });
      return new Response(null, { status: request.method === 'PUT' ? 201 : 204 });
    },
  });
  return { ...result, calls };
}

run().then((result) => {
  process.stdout.write(JSON.stringify(result, null, 2) + '\n');
}).catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : String(error));
  process.exitCode = 1;
});
