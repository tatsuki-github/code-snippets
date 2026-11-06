import type { CaseInput } from '../src/kernel/kernel';

/** すべて充足する最小の案件（借入先 2 件）。各テストはこれを少しだけ壊して使う。 */
export const goodCase = (): CaseInput => ({
  schemaVersion: 0,
  caseId: 'C-2030-001',
  case: { periodStart: '2029-04-01', periodEnd: '2030-03-31', materialityClass: 'A', glTotal: 150_000_000 },
  items: [
    {
      itemId: 'L1', lenderName: '第一銀行', kind: 'loan', bookBalance: 100_000_000, repaidInPeriod: false, relatedParty: false,
      lenderMatch: { state: 'exact', masterId: 'M-001' },
      evidences: [
        { refId: 'EV-1', kind: 'bank_confirmation', balanceDate: '2030-03-31', statedBalance: 100_000_000, hash: 'sha256:aa' },
        { refId: 'EV-2', kind: 'contract', hash: 'sha256:bb' },
      ],
      contract: { validFrom: '2025-04-01', validTo: '2035-03-31' },
      reconciliations: [],
      review: { tasks: [] },
      exclusions: {},
    },
    {
      itemId: 'L2', lenderName: '第二信用金庫', kind: 'loan', bookBalance: 50_000_000, repaidInPeriod: false, relatedParty: false,
      lenderMatch: { state: 'exact', masterId: 'M-002' },
      evidences: [
        { refId: 'EV-3', kind: 'bank_confirmation', balanceDate: '2030-03-31', statedBalance: 50_000_000, hash: 'sha256:cc' },
        { refId: 'EV-4', kind: 'contract', hash: 'sha256:dd' },
      ],
      contract: { validFrom: '2026-04-01', validTo: '2031-03-31' },
      reconciliations: [],
      review: { tasks: [] },
      exclusions: {},
    },
  ],
  ref: { procedureSets: { A: { approved: true, requiredKinds: ['bank_confirmation', 'contract'] }, B: { approved: false, requiredKinds: ['bank_confirmation'] } }, lenderMasterVersion: 'master-2030-03' },
});
