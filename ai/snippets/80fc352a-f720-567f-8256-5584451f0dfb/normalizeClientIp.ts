/** リバースプロキシ配下のクライアント IP を正規化する */
export function normalizeClientIp(input: string): string {
  let v = (input || '').trim();

  v = v.split(',')[0]?.trim() ?? '';

  if (v.toLowerCase().startsWith('::ffff:')) v = v.slice(7);

  const bracket = v.match(/^\[([^\]]+)\](?::\d+)?$/);
  if (bracket) v = bracket[1];

  if (/^\d{1,3}(\.\d{1,3}){3}:\d+$/.test(v)) v = v.replace(/:\d+$/, '');

  return v || 'unknown';
}
