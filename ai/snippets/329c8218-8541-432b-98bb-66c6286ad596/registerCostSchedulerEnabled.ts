export const REGISTER_COST_SCHEDULER_DISABLED_MESSAGE =
  'Register cost rollup is disabled (ENABLE_REGISTER_COST_SCHEDULER=false). Ensure admin rollup workers (ENABLE_CHATBOT_COST_ROLLUP / ENABLE_VECTOR_STORE_COST_ROLLUP) are enabled before disabling.';

const DISABLED_VALUES = new Set(['false', '0', 'off', 'no', 'disabled']);

export function isRegisterCostSchedulerEnabled(): boolean {
  const v = String(process.env.ENABLE_REGISTER_COST_SCHEDULER ?? 'true').trim().toLowerCase();
  return !DISABLED_VALUES.has(v);
}
