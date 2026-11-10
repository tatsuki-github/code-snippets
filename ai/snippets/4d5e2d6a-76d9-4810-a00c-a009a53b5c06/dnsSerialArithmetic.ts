export function compareDnsSerial(candidate: number, current: number) {
  const modulus = 2 ** 32;
  if (![candidate, current].every((n) => Number.isInteger(n) && n >= 0 && n < modulus)) throw new RangeError('Invalid DNS SOA serial');
  const delta = (candidate - current + modulus) % modulus;
  if (delta === 0) return 'equal';
  if (delta === modulus / 2) return 'undefined';
  return delta < modulus / 2 ? 'newer' : 'older';
}
