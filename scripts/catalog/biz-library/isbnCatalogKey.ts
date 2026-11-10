function check13(prefix: string) {
  const sum = [...prefix].reduce((n, digit, index) => n + Number(digit) * (index % 2 ? 3 : 1), 0);
  return String((10 - sum % 10) % 10);
}

export function normalizeIsbn13(input: string) {
  const digits = input.replace(/[ -]/g, '').toUpperCase();
  if (/^\d{9}[\dX]$/.test(digits)) {
    const sum = [...digits].reduce((n, digit, index) => n + (digit === 'X' ? 10 : Number(digit)) * (10 - index), 0);
    if (sum % 11 !== 0) throw new SyntaxError('Invalid ISBN-10 checksum');
    const prefix = '978' + digits.slice(0, 9);
    return prefix + check13(prefix);
  }
  if (!/^(?:978\d{10}|979[1-9]\d{9})$/.test(digits)) throw new SyntaxError('Invalid ISBN format');
  if (digits[12] !== check13(digits.slice(0, 12))) throw new SyntaxError('Invalid ISBN-13 checksum');
  return digits;
}
