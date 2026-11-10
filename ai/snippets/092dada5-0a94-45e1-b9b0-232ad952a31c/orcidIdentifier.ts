export function normalizeOrcid(input: string) {
  const value = input.trim().replace(/^https:\/\/orcid\.org\//i, '').toUpperCase();
  if (!/^(?:\d{15}[\dX]|(?:\d{4}-){3}\d{3}[\dX])$/.test(value)) throw new SyntaxError('Invalid ORCID format');
  const digits = value.replace(/-/g, '');
  let total = 0;
  for (const digit of digits.slice(0, 15)) total = (total + Number(digit)) * 2;
  const check = (12 - total % 11) % 11;
  if ((check === 10 ? 'X' : String(check)) !== digits[15]) throw new SyntaxError('Invalid ORCID checksum');
  const id = digits.match(/.{4}/g)!.join('-');
  return { id, uri: 'https://orcid.org/' + id };
}
