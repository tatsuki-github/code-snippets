import { checkContainerNumber } from './iso6346Container';

export function run(s: { numbers: string[] }) {
  return s.numbers.map(checkContainerNumber);
}
