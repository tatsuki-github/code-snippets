import { planRagErasure } from './ragErasureGraph';

export function run(s: { inventory: Parameters<typeof planRagErasure>[0] }) {
  return planRagErasure(s.inventory, 'a', 's');
}
