import { createHmac } from 'node:crypto';
import { DatabaseSync } from 'node:sqlite';
import { readFile } from 'node:fs/promises';
import { ingestLineWebhook } from './lib/lineWebhookInbox';

async function run() {
  const [path, extra] = process.argv.slice(2);
  if (!path || extra !== undefined) throw new Error('使い方: npm start -- samples/scenario.json');
  const input = JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(await readFile(path)));
  const secret = 'fixture-line-secret';
  const db = new DatabaseSync(':memory:');
  try {
    db.exec('CREATE TABLE inbox (destination TEXT, event_id TEXT, kind TEXT, at INTEGER, PRIMARY KEY(destination, event_id))');
    const insert = db.prepare('INSERT INTO inbox VALUES (?, ?, ?, ?) ON CONFLICT(destination, event_id) DO NOTHING');
    const receive = async (redelivered: boolean) => {
      const raw = Buffer.from(JSON.stringify({
        destination: input.destination,
        events: input.events.map((event: object) => ({ ...event, deliveryContext: { isRedelivery: redelivered } })),
      }));
      const signature = createHmac('sha256', secret).update(raw).digest('base64');
      return ingestLineWebhook(raw, signature, {
        channelSecret: secret, destination: input.destination,
        store: {
          async putMany(destination, events) {
            db.exec('BEGIN');
            try {
              let accepted = 0;
              for (const event of events) accepted += Number(insert.run(destination, event.webhookEventId, event.type, event.timestamp).changes);
              db.exec('COMMIT');
              return accepted;
            } catch (error) {
              db.exec('ROLLBACK');
              throw error;
            }
          },
        },
      });
    };
    const first = await receive(false);
    const retry = await receive(true);
    return { first, retry, rows: db.prepare('SELECT COUNT(*) AS count FROM inbox').get()?.count };
  } finally {
    db.close();
  }
}

run().then((result) => {
  process.stdout.write(JSON.stringify(result, null, 2) + '\n');
}).catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : String(error));
  process.exitCode = 1;
});
