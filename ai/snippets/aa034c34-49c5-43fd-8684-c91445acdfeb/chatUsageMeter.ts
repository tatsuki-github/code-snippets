/**
 * Chatbot usage meters and 70/90/100 cap warnings (shared by evaluate + GET).
 * limitCost usedYen is max(wallet chatbot yen, Admin billing CSV). Ratio 70/90/100
 * still uses used/cap; lock uses Admin `used > cap`.
 */

export const CAP_WARNING_RATIO_70 = 0.7;
export const CAP_WARNING_RATIO_90 = 0.9;

export type ChatUsageMeter = {
  usedYen: number;
  capYen: number | null;
  ratio: number | null;
  exceeded: boolean;
};

export type ChatUsageWarningLevel = 70 | 90 | 100;

export type ChatUsageWarningScope = 'workspace' | 'group';

export type ChatUsageWarningCode =
  | 'WORKSPACE_CAP_70'
  | 'WORKSPACE_CAP_90'
  | 'WORKSPACE_CAP_100'
  | 'GROUP_CAP_70'
  | 'GROUP_CAP_90'
  | 'GROUP_CAP_100'
  | 'WORKSPACE_CREDIT_90'
  | 'WORKSPACE_CREDIT_100';

/** Azure Credit alerts: 90% / 100% of prepayment consumed (not remaining %). */
export const CREDIT_WARNING_RATIO_90 = 0.9;

export type ChatUsageWarning = {
  scope: ChatUsageWarningScope;
  level: ChatUsageWarningLevel;
  code: ChatUsageWarningCode;
};

export const EMPTY_CHAT_USAGE_METER: ChatUsageMeter = {
  usedYen: 0,
  capYen: null,
  ratio: null,
  exceeded: false,
};

export function resolveChatUsageCapYen(limitCost: number | null | undefined): number | null {
  if (limitCost == null || limitCost === undefined) {
    return null;
  }
  const cap = Number(limitCost);
  if (!Number.isFinite(cap) || cap <= 0) {
    return null;
  }
  return cap;
}

export function buildChatUsageMeter(usedYen: number, capYen: number | null): ChatUsageMeter {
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

/**
 * 製品 limitCost のロックは Admin `isCostLimitExceeded` と同じ `used > cap`。
 * `buildChatUsageMeter` の `>=`（警告 ratio=1）は変えない。
 */
export function buildAdminAlignedLimitCostMeter(usedYen: number, capYen: number): ChatUsageMeter {
  const meter = buildChatUsageMeter(usedYen, capYen);
  return { ...meter, exceeded: meter.usedYen > capYen };
}

/** Highest matching threshold only: 100 > 90 > 70. */
export function warningLevelFromRatio(ratio: number | null): ChatUsageWarningLevel | null {
  if (ratio == null || !Number.isFinite(ratio)) {
    return null;
  }
  if (ratio >= 1) {
    return 100;
  }
  if (ratio >= CAP_WARNING_RATIO_90) {
    return 90;
  }
  if (ratio >= CAP_WARNING_RATIO_70) {
    return 70;
  }
  return null;
}

function warningCodeFor(
  scope: ChatUsageWarningScope,
  level: ChatUsageWarningLevel,
): ChatUsageWarningCode {
  if (scope === 'workspace') {
    if (level === 70) return 'WORKSPACE_CAP_70';
    if (level === 90) return 'WORKSPACE_CAP_90';
    return 'WORKSPACE_CAP_100';
  }
  if (level === 70) return 'GROUP_CAP_70';
  if (level === 90) return 'GROUP_CAP_90';
  return 'GROUP_CAP_100';
}

/** Highest matching credit threshold only: 100 > 90 (no 70). */
export function warningLevelFromConsumedRatio(ratio: number | null): 90 | 100 | null {
  if (ratio == null || !Number.isFinite(ratio)) {
    return null;
  }
  if (ratio >= 1) {
    return 100;
  }
  if (ratio >= CREDIT_WARNING_RATIO_90) {
    return 90;
  }
  return null;
}

export function buildVoucherCreditConsumptionRatio(
  totalJpy: number,
  usageJpy: number,
): number | null {
  const total = Number.isFinite(totalJpy) && totalJpy > 0 ? totalJpy : 0;
  const used = Number.isFinite(usageJpy) && usageJpy >= 0 ? usageJpy : 0;
  if (total <= 0) {
    return null;
  }
  return used / total;
}

export function warningsFromCreditConsumption(consumedRatio: number | null): ChatUsageWarning[] {
  const level = warningLevelFromConsumedRatio(consumedRatio);
  if (level == null) {
    return [];
  }
  return [
    {
      scope: 'workspace',
      level,
      code: level === 90 ? 'WORKSPACE_CREDIT_90' : 'WORKSPACE_CREDIT_100',
    },
  ];
}

export function mergeChatUsageWarnings(...groups: ChatUsageWarning[][]): ChatUsageWarning[] {
  return groups.flat();
}

function isCreditWarningCode(code: string): boolean {
  return code === 'WORKSPACE_CREDIT_90' || code === 'WORKSPACE_CREDIT_100';
}

/** Owner/admin only: voucher credit threshold warnings (ADR-044). */
export function filterCreditWarningsForBillingRole(
  warnings: ChatUsageWarning[] | undefined,
  canManageBilling: boolean,
): ChatUsageWarning[] {
  if (!Array.isArray(warnings) || warnings.length === 0) {
    return [];
  }
  if (canManageBilling) {
    return warnings;
  }
  return warnings.filter((warning) => !isCreditWarningCode(warning.code));
}

export function warningsFromMeters(
  workspace: ChatUsageMeter,
  group?: ChatUsageMeter,
): ChatUsageWarning[] {
  const warnings: ChatUsageWarning[] = [];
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
