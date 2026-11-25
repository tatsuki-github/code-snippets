import { evaluate, validatePolicy } from './abacPolicy';

// 規則は DB や設定ファイルに JSON で置き、読み込み時に検査する
const policy = validatePolicy({
  version: 1,
  rules: [
    { id: 'deny-retired', effect: 'deny', actions: ['*'], when: { attr: 'subject.status', op: 'eq', value: 'retired' } },
    { id: 'read-own-dept', effect: 'allow', actions: ['contract:read'], resourceType: 'contract', when: { attr: 'resource.dept', op: 'eq', value: { ref: 'subject.dept' } } },
    {
      id: 'legal-review',
      effect: 'allow',
      actions: ['contract:approve'],
      resourceType: 'contract',
      when: {
        all: [
          { attr: 'subject.roles', op: 'contains', value: 'legal' },
          { attr: 'resource.amount', op: 'lte', value: 10_000_000 },
          { attr: 'env.ip', op: 'cidr', value: '10.0.0.0/8' },
        ],
      },
    },
  ],
});

// API のハンドラーで（subject はログイン中の利用者、resource は DB から読んだ行）
const decision = evaluate(policy, {
  subject: { id: 'u-7', dept: 'legal', roles: ['legal'], status: 'active' },
  resource: { type: 'contract', id: 'C-100', dept: 'sales', amount: 3_000_000 },
  action: 'contract:approve',
  env: { ip: '10.20.0.5' },
});
console.log(decision.allowed, decision.reason); // true 許可の規則 legal-review に当たった
// 拒否のときは decision.trace を監査ログへ（利用者には「権限がありません」だけを返す）
