export type ConsoleBellWarningLevel = 70 | 90 | 100;

export type ConsoleBellWarning = {
  scope: 'workspace';
  level: ConsoleBellWarningLevel;
  code: string;
  product?: 'chatbot' | 'agent-studio' | 'credit';
};

function crossedLevels(ratio: number): ConsoleBellWarningLevel[] {
  const levels: ConsoleBellWarningLevel[] = [];
  if (ratio >= 0.7) levels.push(70);
  if (ratio >= 0.9) levels.push(90);
  if (ratio >= 1) levels.push(100);
  return levels;
}

export function capWarningsForProduct(
  product: 'chatbot' | 'agent-studio',
  usedYen: number,
  capYen: number | null,
): ConsoleBellWarning[] {
  if (capYen == null || !(capYen > 0) || !(usedYen >= 0) || !Number.isFinite(usedYen)) {
    return [];
  }
  const ratio = usedYen / capYen;
  const prefix = product === 'chatbot' ? 'CHATBOT_WORKSPACE_CAP' : 'AGENT_STUDIO_WORKSPACE_CAP';
  return crossedLevels(ratio).map((level) => ({
    scope: 'workspace',
    level,
    code: `${prefix}_${level}`,
    product,
  }));
}

export function creditWarnings(usedYen: number, poolYen: number): ConsoleBellWarning[] {
  if (!(poolYen > 0) || !(usedYen >= 0) || !Number.isFinite(usedYen) || !Number.isFinite(poolYen)) {
    return [];
  }
  const ratio = usedYen / poolYen;
  const out: ConsoleBellWarning[] = [];
  if (ratio >= 0.9) {
    out.push({
      scope: 'workspace',
      level: 90,
      code: 'WORKSPACE_CREDIT_90',
      product: 'credit',
    });
  }
  if (ratio >= 1) {
    out.push({
      scope: 'workspace',
      level: 100,
      code: 'WORKSPACE_CREDIT_100',
      product: 'credit',
    });
  }
  return out;
}
