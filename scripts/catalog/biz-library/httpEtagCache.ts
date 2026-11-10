const tagPattern = '(?:W/)?"[\\x21\\x23-\\x7e\\x80-\\xff]*"';
const validTag = new RegExp('^' + tagPattern + '$');
const weakValue = (tag: string) => tag.replace(/^W\//, '');

export function planEtagRevalidation(
  method: 'GET' | 'HEAD', etag: string, ifNoneMatch: string | null | undefined,
): { status: 200 | 304; sendBody: boolean; etag: string } {
  if (!validTag.test(etag)) throw new TypeError('Invalid current ETag');
  const full = { status: 200, sendBody: method === 'GET', etag } as const;
  if (!ifNoneMatch || ifNoneMatch.length > 8192) return full;
  const header = ifNoneMatch.trim();
  const cached = { status: 304, sendBody: false, etag } as const;
  if (header === '*') return cached;
  const member = new RegExp('[ \\t]*(?:(' + tagPattern + ')[ \\t]*)?(,|$)', 'y');
  let matches = false;
  let cursor = 0;
  while (cursor < header.length) {
    member.lastIndex = cursor;
    const result = member.exec(header);
    if (!result || member.lastIndex === cursor) return full;
    if (result[1] && weakValue(result[1]) === weakValue(etag)) matches = true;
    cursor = member.lastIndex;
  }
  return matches ? cached : full;
}
