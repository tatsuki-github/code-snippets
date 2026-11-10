import { inspectFitsPrimaryHeader } from './fitsPrimaryHeader';

export function run(s: { cards: string[] }) {
  const header = s.cards.map((card) => card.padEnd(80)).join('');
  return inspectFitsPrimaryHeader(new TextEncoder().encode(header.padEnd(Math.ceil(header.length / 2880) * 2880)));
}
