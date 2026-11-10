import { simulateBacnetPriorities, type PriorityCommand } from './bacnetPrioritySimulation';

export function run(s: { fallback: number; commands: PriorityCommand[] }) {
  return simulateBacnetPriorities(Array(16).fill(null), s.fallback, s.commands);
}
