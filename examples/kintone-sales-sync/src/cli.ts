import { readFile } from 'node:fs/promises';
import { syncKintoneStringFields } from './lib/kintoneRevisionSync';

async function run() {
  const [path, extra] = process.argv.slice(2);
  if (!path || extra !== undefined) throw new Error('使い方: npm start -- samples/scenario.json');
  const input = JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(await readFile(path)));
  let update: unknown;
  const result = await syncKintoneStringFields({
    subdomain: 'fixture', apiToken: 'fixture-token',
    fetchImpl: async (url, request) => {
      if (!url.startsWith('https://fixture.cybozu.com/k/v1/record.json')) throw new Error('unexpected kintone URL');
      if (request.method === 'GET') return Response.json({ record: input.record });
      if (request.method !== 'PUT' || !request.body) throw new Error('unexpected kintone request');
      update = JSON.parse(request.body);
      return Response.json({ revision: '8' });
    },
  }, input.app, input.id, input.desired);
  return { result, update };
}

run().then((result) => {
  process.stdout.write(JSON.stringify(result, null, 2) + '\n');
}).catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : String(error));
  process.exitCode = 1;
});
