import { collectCalendarSync } from './googleCalendarSync';

const client = { request: async <T>() => ({ items: [{ id: 'demo' }], nextSyncToken: 'next' }) as T };
console.log(await collectCalendarSync(client, 'primary'));
