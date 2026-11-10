import { checkLighthouseBudget } from './lighthouseBudget';

console.log(checkLighthouseBudget([{
  lighthouseVersion: '12.8.2', finalDisplayedUrl: 'https://example.com/',
  configSettings: { formFactor: 'mobile', throttlingMethod: 'simulate' },
  audits: {
    'largest-contentful-paint': { numericUnit: 'millisecond', numericValue: 2400 },
    'cumulative-layout-shift': { numericUnit: 'unitless', numericValue: 0.05 },
    'total-blocking-time': { numericUnit: 'millisecond', numericValue: 150 },
  },
}], { lcpMs: 2500, cls: 0.1, tbtMs: 200 }));
