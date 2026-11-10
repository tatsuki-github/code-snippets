import { verifyHubSpotWebhookV3, type HubSpotRequest } from './hubspotWebhookV3';

export async function run({ request, secret, now }: { request: HubSpotRequest; secret: string; now: number }) {
  return {
    accepted: await verifyHubSpotWebhookV3(request, secret, now),
    tampered: await verifyHubSpotWebhookV3({ ...request, rawBody: '{"id":43}' }, secret, now),
    expired: await verifyHubSpotWebhookV3(request, secret, now + 300_001),
  };
}
