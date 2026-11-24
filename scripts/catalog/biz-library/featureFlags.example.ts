import { evaluateFlag, validateFlag, type FlagDefinition } from './featureFlags';

// 新しい請求書画面: 社内テナントは全員、有料プランの iOS 2.3 以上は 20%、それ以外は 5% に公開
const newInvoiceUi: FlagDefinition<'on' | 'off'> = {
  key: 'new-invoice-ui',
  enabled: true,
  variants: ['on', 'off'],
  defaultVariant: 'off',
  offVariant: 'off',
  overrides: { tenants: { 'tenant-internal': 'on' }, users: { 'user-vip-complaint': 'off' } },
  rules: [{ id: 'paid-ios', when: [{ attr: 'plan', op: 'in', values: ['pro', 'enterprise'] }, { attr: 'appVersion', op: 'semverGte', value: '2.3.0' }], rollout: { on: 20 } }],
  rollout: { on: 5 },
};
console.log(validateFlag(newInvoiceUi)); // []（保存前に定義の誤りを確認）

const result = evaluateFlag(newInvoiceUi, { key: 'user-123', tenantId: 'tenant-a', attributes: { plan: 'pro', appVersion: '2.4.1' } });
console.log(result); // { variant: 'on' | 'off', reason: 'rule:paid-ios' など }

// 障害が起きたら enabled: false にするだけで、全員 offVariant に戻る
console.log(evaluateFlag({ ...newInvoiceUi, enabled: false }, { key: 'user-123' })); // { variant: 'off', reason: 'disabled' }
