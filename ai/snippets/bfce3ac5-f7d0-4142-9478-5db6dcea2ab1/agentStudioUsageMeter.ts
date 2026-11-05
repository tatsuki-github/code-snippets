/**
 * Agent Studio usage meters and 70/90/100 cap warnings (shared by evaluate + GET).
 * Patterned on Chatbot chatUsageMeter; meters use agent_studio yen vs agentStudioLimitCost.
 */

export const CAP_WARNING_RATIO_70 = 0.7;
export const CAP_WARNING_RATIO_90 = 0.9;
export const CREDIT_WARNING_RATIO_90 = 0.9;

export type AgentStudioUsageMeter = {
  usedYen: number;
  capYen: number | null;
  ratio: number | null;
  exceeded: boolean;
};

export type AgentStudioUsageWarningLevel = 70 | 90 | 100;

export type AgentStudioUsageWarningScope = 'workspace' | 'group';

export type AgentStudioUsageWarningCode =
  | 'WORKSPACE_CAP_70'
  | 'WORKSPACE_CAP_90'
  | 'WORKSPACE_CAP_100'
  | 'GROUP_CAP_70'
  | 'GROUP_CAP_90'
  | 'GROUP_CAP_100'
  | 'WORKSPACE_CREDIT_90'
  | 'WORKSPACE_CREDIT_100';

export type AgentStudioUsageWarning = {
  scope: AgentStudioUsageWarningScope;
  level: AgentStudioUsageWarningLevel;
  code: AgentStudioUsageWarningCode;
};

export const EMPTY_AGENT_STUDIO_USAGE_METER: AgentStudioUsageMeter = {
  usedYen: 0,
  capYen: null,
  ratio: null,
  exceeded: false,
};

export function buildAgentStudioUsageMeter(
  usedYen: number,
  capYen: number | null,
): AgentStudioUsageMeter {
  const used = Number.isFinite(usedYen) && usedYen >= 0 ? usedYen : 0;
  if (capYen == null) {
    return { usedYen: used, capYen: null, ratio: null, exceeded: false };
  }
  return {
    usedYen: used,
    capYen,
    ratio: used / capYen,
    exceeded: used >= capYen,
  };
}

/** Highest matching threshold only: 100 > 90 > 70. */
export function warningLevelFromRatio(
  ratio: number | null,
): AgentStudioUsageWarningLevel | null {
  if (ratio == null || !Number.isFinite(ratio)) {
    return null;
  }
  if (ratio >= 1) return 100;
  if (ratio >= CAP_WARNING_RATIO_90) return 90;
  if (ratio >= CAP_WARNING_RATIO_70) return 70;
  return null;
}

function warningCodeFor(
  scope: AgentStudioUsageWarningScope,
  level: AgentStudioUsageWarningLevel,
): AgentStudioUsageWarningCode {
  if (scope === 'workspace') {
    if (level === 70) return 'WORKSPACE_CAP_70';
    if (level === 90) return 'WORKSPACE_CAP_90';
    return 'WORKSPACE_CAP_100';
  }
  if (level === 70) return 'GROUP_CAP_70';
  if (level === 90) return 'GROUP_CAP_90';
  return 'GROUP_CAP_100';
}

export function warningLevelFromConsumedRatio(ratio: number | null): 90 | 100 | null {
  if (ratio == null || !Number.isFinite(ratio)) return null;
  if (ratio >= 1) return 100;
  if (ratio >= CREDIT_WARNING_RATIO_90) return 90;
  return null;
}

export function buildVoucherCreditConsumptionRatio(
  totalJpy: number,
  usageJpy: number,
): number | null {
  const total = Number.isFinite(totalJpy) && totalJpy > 0 ? totalJpy : 0;
  const used = Number.isFinite(usageJpy) && usageJpy >= 0 ? usageJpy : 0;
  if (total <= 0) return null;
  return used / total;
}

export function warningsFromCreditConsumption(
  consumedRatio: number | null,
): AgentStudioUsageWarning[] {
  const level = warningLevelFromConsumedRatio(consumedRatio);
  if (level == null) return [];
  return [
    {
      scope: 'workspace',
      level,
      code: level === 90 ? 'WORKSPACE_CREDIT_90' : 'WORKSPACE_CREDIT_100',
    },
  ];
}

export function warningsFromMeters(
  workspace: AgentStudioUsageMeter,
  group?: AgentStudioUsageMeter,
): AgentStudioUsageWarning[] {
  const warnings: AgentStudioUsageWarning[] = [];
  const wsLevel = warningLevelFromRatio(workspace.ratio);
  if (wsLevel != null) {
    warnings.push({
      scope: 'workspace',
      level: wsLevel,
      code: warningCodeFor('workspace', wsLevel),
    });
  }
  if (group) {
    const groupLevel = warningLevelFromRatio(group.ratio);
    if (groupLevel != null) {
      warnings.push({
        scope: 'group',
        level: groupLevel,
        code: warningCodeFor('group', groupLevel),
      });
    }
  }
  return warnings;
}

function isCreditWarningCode(code: string): boolean {
  return code === 'WORKSPACE_CREDIT_90' || code === 'WORKSPACE_CREDIT_100';
}

export function filterCreditWarningsForBillingRole(
  warnings: AgentStudioUsageWarning[] | undefined,
  canManageBilling: boolean,
): AgentStudioUsageWarning[] {
  if (!Array.isArray(warnings) || warnings.length === 0) return [];
  if (canManageBilling) return warnings;
  return warnings.filter((warning) => !isCreditWarningCode(warning.code));
}
