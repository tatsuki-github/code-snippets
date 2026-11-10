import { selectVcfSnvs } from './vcfTargetSnv';

export async function run(s: { text: string; region: Parameters<typeof selectVcfSnvs>[1] }) {
  const rows = [];
  for await (const row of selectVcfSnvs([new TextEncoder().encode(s.text)], s.region)) rows.push(row);
  return rows;
}
