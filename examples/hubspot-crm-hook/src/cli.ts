import { readFile } from 'node:fs/promises';
import { verifyHubSpotWebhookV3, type HubSpotRequest } from './lib/hubspotWebhookV3';

export async function run({ request, secret, now }: { request: HubSpotRequest; secret: string; now: number }) {
  return {
    accepted: await verifyHubSpotWebhookV3(request, secret, now),
    tampered: await verifyHubSpotWebhookV3({ ...request, rawBody: '{"id":43}' }, secret, now),
    expired: await verifyHubSpotWebhookV3(request, secret, now + 300_001),
  };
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
