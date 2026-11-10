function parseNetwork(cidr: string) {
  const [host, raw, extra] = cidr.split('/');
  if (extra !== undefined || !/^(?:0|[1-9]\d{0,2})$/.test(raw ?? '')) throw new SyntaxError('Invalid CIDR prefix');
  const prefix = Number(raw);
  let address = 0n;
  const bits = host.includes(':') ? 128 : 32;
  if (prefix > bits) throw new SyntaxError('Invalid CIDR prefix');
  if (bits === 32) {
    const parts = host.split('.');
    if (parts.length !== 4 || parts.some((p) => !/^(?:0|[1-9]\d{0,2})$/.test(p) || Number(p) > 255)) {
      throw new SyntaxError('Invalid IPv4 CIDR address');
    }
    for (const part of parts) address = address * 256n + BigInt(part);
  } else {
    if (!/^[a-f0-9:.]+$/i.test(host)) throw new SyntaxError('Invalid IPv6 CIDR address');
    let canonical: string;
    try { canonical = new URL('http://[' + host + ']/').hostname.slice(1, -1); }
    catch { throw new SyntaxError('Invalid IPv6 CIDR address'); }
    const sides = canonical.split('::').map((side) => side ? side.split(':') : []);
    const expanded = sides.length === 1 ? sides[0] : [...sides[0], ...Array<string>(8 - sides[0].length - sides[1].length).fill('0'), ...sides[1]];
    for (const part of expanded) address = (address << 16n) + BigInt('0x' + part);
  }
  const shift = BigInt(bits - prefix);
  const start = (address >> shift) << shift;
  return { bits, start, end: start + (1n << shift) - 1n };
}

export function cidrsOverlap(a: string, b: string): boolean {
  const left = parseNetwork(a), right = parseNetwork(b);
  return left.bits === right.bits && left.start <= right.end && right.start <= left.end;
}
