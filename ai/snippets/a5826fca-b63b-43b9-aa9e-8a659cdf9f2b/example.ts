import { ingestLineWebhook } from './lineWebhookInbox';

const raw = new TextEncoder().encode('{"destination":"demo","events":[]}');
console.log(await ingestLineWebhook(raw, null, {
  channelSecret: 'configured-secret', destination: 'demo',
  store: { putMany: async () => { throw new Error('wire an atomic inbox store'); } },
}).catch((error: Error) => error.message)); // invalid LINE signature
