const METRICS = [
  ['lcpMs', 'largest-contentful-paint', 'millisecond'],
  ['cls', 'cumulative-layout-shift', 'unitless'],
  ['tbtMs', 'total-blocking-time', 'millisecond'],
] as const;
type Metric = typeof METRICS[number][0];
export type LighthouseLimits = Record<Metric, number>;
export type LighthouseBudgetResult = {
  url: string; runs: number; medians: LighthouseLimits; passes: boolean;
  violations: { metric: Metric; actual: number; limit: number }[];
};

function object(value: unknown, label: string): Record<string, unknown> {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) throw new TypeError(`invalid Lighthouse ${label}`);
  return value as Record<string, unknown>;
}
function measurement(value: unknown, label: string): number {
  if (typeof value !== 'number' || !Number.isFinite(value) || value < 0) throw new TypeError(`invalid Lighthouse ${label}`);
  return value;
}
function median(values: number[]): number {
  values.sort((a, b) => a - b);
  const middle = Math.floor(values.length / 2);
  return values.length % 2 === 1 ? values[middle] : values[middle - 1] / 2 + values[middle] / 2;
}

/** 同一条件で計測した Lighthouse JSON の LCP・CLS・TBT を中央値で判定する。 */
export function checkLighthouseBudget(reports: readonly unknown[], limits: LighthouseLimits): LighthouseBudgetResult {
  if (!Array.isArray(reports) || reports.length === 0) throw new TypeError('at least one Lighthouse report is required');
  const values: Record<Metric, number[]> = { lcpMs: [], cls: [], tbtMs: [] };
  let url = '';
  let profile = '';
  for (const [index, input] of reports.entries()) {
    const report = object(input, 'report');
    const settings = object(report.configSettings, 'configSettings');
    const page = report.finalDisplayedUrl ?? report.finalUrl;
    if (report.runtimeError != null || typeof page !== 'string' || !/^https?:\/\//i.test(page) || !URL.canParse(page)
      || typeof report.lighthouseVersion !== 'string' || !report.lighthouseVersion
      || (settings.formFactor !== 'mobile' && settings.formFactor !== 'desktop')
      || typeof settings.throttlingMethod !== 'string' || !settings.throttlingMethod) {
      throw new TypeError('invalid or failed Lighthouse run');
    }
    const key = JSON.stringify([report.lighthouseVersion, settings.formFactor, settings.throttlingMethod]);
    if (index > 0 && (page !== url || key !== profile)) throw new Error('Lighthouse runs are not comparable');
    url = page;
    profile = key;
    const audits = object(report.audits, 'audits');
    for (const [metric, auditId, unit] of METRICS) {
      const audit = object(audits[auditId], auditId);
      if (audit.numericUnit !== unit || ['error', 'notApplicable'].some((value) => audit.scoreDisplayMode === value)) {
        throw new TypeError(`unexpected unit or status for Lighthouse ${auditId}`);
      }
      values[metric].push(measurement(audit.numericValue, auditId));
    }
  }
  const medians = { lcpMs: median(values.lcpMs), cls: median(values.cls), tbtMs: median(values.tbtMs) };
  const violations: LighthouseBudgetResult['violations'] = [];
  for (const [metric] of METRICS) {
    const limit = measurement(limits?.[metric], `${metric} limit`);
    if (medians[metric] > limit) violations.push({ metric, actual: medians[metric], limit });
  }
  return { url, runs: reports.length, medians, passes: violations.length === 0, violations };
}
