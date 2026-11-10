import { selectDropboxChanges } from './dropboxWebhook';

export async function run(s: { body: string; signature: string; secret: string; connected: string[] }) {
  return {
    accounts: await selectDropboxChanges(s.body, s.signature, s.secret, new Set(s.connected)),
    denied: await selectDropboxChanges(s.body, 'bad', s.secret, new Set(s.connected)),
  };
}
