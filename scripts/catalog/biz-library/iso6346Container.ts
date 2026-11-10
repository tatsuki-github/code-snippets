export function checkContainerNumber(input: string) {
  if (typeof input !== 'string' || /[^0-9a-z -]/i.test(input)) throw new SyntaxError('Invalid ISO 6346 number');
  const number = input.replace(/[ -]/g, '').toUpperCase();
  if (!/^[A-Z]{3}[UJZ]\d{7}$/.test(number)) throw new SyntaxError('Invalid ISO 6346 number');
  let sum = 0;
  for (let i = 0; i < 10; i++) {
    const char = number.charCodeAt(i);
    const index = char - 65 + 10;
    const value = char < 65 ? char - 48 : index + Math.floor((index - 1) / 10);
    sum += value * 2 ** i;
  }
  const expected = sum % 11 % 10;
  return { number, owner: number.slice(0, 3), equipment: number[3], serial: number.slice(4, 10), expected, valid: expected === Number(number[10]) };
}
