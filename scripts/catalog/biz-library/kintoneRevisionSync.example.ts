import { syncKintoneStringFields } from './kintoneRevisionSync';

const result = await syncKintoneStringFields({
  subdomain: 'demo', apiToken: 'demo-token',
  fetchImpl: async () => Response.json({ record: { $revision: { value: '7' }, Stage: { value: 'Won' } } }),
}, 1, 10, { Stage: 'Won' });
console.log(result); // unchanged, revision 7
