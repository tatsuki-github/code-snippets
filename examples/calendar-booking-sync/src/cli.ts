import { generateKeyPairSync } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { createGoogleClient } from './lib/googleApi';
import { collectCalendarSync } from './lib/googleCalendarSync';

async function run() {
  const [path, extra] = process.argv.slice(2);
  if (!path || extra !== undefined) throw new Error('使い方: npm start -- samples/scenario.json');
  const input = JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(await readFile(path)));
  const { privateKey } = generateKeyPairSync('rsa', { modulusLength: 2048 });
  const queryTokens: (string | null)[][] = [];
  const client = createGoogleClient({
    clientEmail: 'fixture@example.com',
    privateKey: privateKey.export({ type: 'pkcs8', format: 'pem' }).toString(),
    scopes: ['https://www.googleapis.com/auth/calendar.readonly'],
    fetchImpl: async (url, request) => {
      if (url === 'https://oauth2.googleapis.com/token') return Response.json({ access_token: 'fixture-token', expires_in: 3600 });
      if (request.headers.Authorization !== 'Bearer fixture-token') throw new Error('missing Calendar token');
      const params = new URL(url).searchParams;
      queryTokens.push([params.get('syncToken'), params.get('pageToken')]);
      const page = input.pages[queryTokens.length - 1];
      if (!page) throw new Error('unexpected Calendar request');
      return Response.json(page.body, { status: page.status });
    },
  });
  const batch = await collectCalendarSync(client, input.calendarId, input.syncToken);
  return { batch, queryTokens };
}

run().then((result) => {
  process.stdout.write(JSON.stringify(result, null, 2) + '\n');
}).catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : String(error));
  process.exitCode = 1;
});
