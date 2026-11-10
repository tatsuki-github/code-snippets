export type TerraformReviewFinding = {
  reason: 'plan-errored' | 'incomplete-plan' | 'action-invocations' | 'delete' | 'replace' | 'forget';
  address?: string;
};

const ROUTINE = new Set(['no-op', 'read', 'create', 'update']);
const REVIEW = new Map<string, 'delete' | 'replace' | 'forget'>([
  ['delete', 'delete'],
  ['delete,create', 'replace'], ['create,delete', 'replace'],
  ['forget', 'forget'], ['create,forget', 'forget'],
]);

function record(value: unknown, label: string): Record<string, unknown> {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) throw new TypeError(`invalid Terraform ${label}`);
  return value as Record<string, unknown>;
}

/** terraform show -json の plan からレビュー対象を抽出する。リソースの値は出力しない。 */
export function reviewTerraformPlan(input: unknown): { requiresReview: boolean; findings: TerraformReviewFinding[] } {
  const plan = record(input, 'plan');
  if (typeof plan.format_version !== 'string' || !/^1\.\d+$/.test(plan.format_version)) {
    throw new TypeError('unsupported Terraform plan format');
  }
  if (plan.errored !== true) record(plan.planned_values, 'planned_values');
  const findings: TerraformReviewFinding[] = [];
  for (const flag of ['errored', 'complete', 'applyable'] as const) {
    if (plan[flag] !== undefined && typeof plan[flag] !== 'boolean') throw new TypeError(`invalid Terraform ${flag}`);
  }
  if (plan.errored === true) findings.push({ reason: 'plan-errored' });
  const entries = (key: string): unknown[] => {
    const value = plan[key];
    if (value === undefined) return [];
    if (!Array.isArray(value)) throw new TypeError(`invalid Terraform ${key}`);
    return value;
  };
  const deferred = entries('deferred_changes').length + entries('deferred_action_invocations').length;
  if (plan.complete === false || deferred > 0) findings.push({ reason: 'incomplete-plan' });
  if (entries('action_invocations').length > 0) findings.push({ reason: 'action-invocations' });
  for (const value of entries('resource_changes')) {
    const { address, mode, change } = record(value, 'resource change');
    if (typeof address !== 'string' || !address || (mode !== 'managed' && mode !== 'data')) {
      throw new TypeError('invalid Terraform resource address or mode');
    }
    const { actions } = record(change, 'change');
    if (!Array.isArray(actions) || actions.some((action) => typeof action !== 'string' || action.includes(','))) {
      throw new TypeError('invalid Terraform actions');
    }
    const key = actions.join(',');
    const reason = REVIEW.get(key);
    if (!reason && !ROUTINE.has(key)) throw new TypeError('unsupported Terraform action combination');
    if (reason && mode === 'managed') findings.push({ reason, address });
  }
  return { requiresReview: findings.length > 0, findings };
}
