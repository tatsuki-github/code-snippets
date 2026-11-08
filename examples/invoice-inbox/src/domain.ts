import { defineMachine } from './lib/stateMachine';
import { summarizeInvoice, type TaxRate } from './lib/jpTax';
import { parseInvoiceNumber } from './lib/invoiceNumber';
import { normalizeCompanyName } from './lib/kana';
import type { StoredEvent } from './lib/eventStore';

/** 請求書の集約(1 通の請求書)。状態はイベントから求め、保存しない。 */
export type Line = { description: string; amount: number; taxRate: 8 | 10 };   // amount は税抜
export type Fields = { vendorName: string | null; registrationNo: string | null; invoiceNo: string | null; issueDate: string | null; dueDate: string | null; lines: Line[]; total: number | null };
export type Status = 'received' | 'extracted' | 'extraction_failed' | 'pending_approval' | 'approved' | 'rejected' | 'payment_scheduled' | 'paid' | 'void';
export type Invoice = {
  exists: boolean; id: string; status: Status; fileId: string | null; fileName: string; fields: Fields; warnings: string[];
  submittedBy: number | null; requiredApprovals: number; approvals: number[]; rejectedReason: string | null; payOn: string | null; paidOn: string | null; voidReason: string | null; receivedAt: string; updatedAt: string;
};
export const EMPTY_FIELDS: Fields = { vendorName: null, registrationNo: null, invoiceNo: null, issueDate: null, dueDate: null, lines: [], total: null };
export const initial = (id: string): Invoice => ({ exists: false, id, status: 'received', fileId: null, fileName: '', fields: EMPTY_FIELDS, warnings: [], submittedBy: null, requiredApprovals: 0, approvals: [], rejectedReason: null, payOn: null, paidOn: null, voidReason: null, receivedAt: '', updatedAt: '' });

export type Cmd = 'extract' | 'correct' | 'submit' | 'approve' | 'reject' | 'schedule' | 'pay' | 'void';
/** どの状態でどの操作ができるか(遷移表)。状態の判定を 1 か所に集める。 */
export const flow = defineMachine<Status, Cmd>({
  initial: 'received', final: ['paid', 'void'],
  transitions: [
    { from: ['received', 'extraction_failed'], event: 'extract', to: 'extracted' },
    { from: ['extracted', 'extraction_failed', 'rejected', 'received'], event: 'correct', to: 'extracted' },
    { from: ['extracted', 'rejected'], event: 'submit', to: 'pending_approval' },
    { from: 'pending_approval', event: 'approve', to: 'approved' },
    { from: 'pending_approval', event: 'reject', to: 'rejected' },
    { from: 'approved', event: 'schedule', to: 'payment_scheduled' },
    { from: 'payment_scheduled', event: 'pay', to: 'paid' },
    { from: ['received', 'extracted', 'extraction_failed', 'pending_approval', 'approved', 'rejected', 'payment_scheduled'], event: 'void', to: 'void' },
  ],
});

/** 承認の必要人数: 100 万円(税込)以上は 2 人。 */
export const approvalsRequired = (total: number) => (total >= 1_000_000 ? 2 : 1);

/** 抽出・訂正された項目の検査。ブロックはしないが、人が確認すべき点を警告として残す。 */
export function inspect(f: Fields): string[] {
  const w: string[] = [];
  if (f.registrationNo) { const p = parseInvoiceNumber(f.registrationNo); if (!p.valid) w.push('registration_no_format'); }
  else w.push('registration_no_missing');   // 適格請求書の登録番号が無い(仕入税額控除に影響)
  if (f.lines.length && f.total !== null) {
    try {
      const sum = summarizeInvoice(f.lines.map((l) => ({ amount: l.amount, rate: l.taxRate as TaxRate })));
      if (sum.total !== f.total) w.push('total_mismatch'); // 明細から計算した税込合計と、請求書の合計が合わない
    } catch {
      w.push('invalid_lines'); // AI が 8/10 以外の税率や整数でない金額を返した場合も、落とさず人の確認に回す
    }
  }
  if (f.issueDate && f.dueDate && f.dueDate < f.issueDate) w.push('due_before_issue');
  return w;
}
export const complete = (f: Fields): string[] => {
  const missing: string[] = [];
  if (!f.vendorName) missing.push('vendorName');
  if (!f.invoiceNo) missing.push('invoiceNo');
  if (!f.issueDate) missing.push('issueDate');
  if (f.total === null || f.total <= 0) missing.push('total');
  return missing;
};
export const vendorKey = (name: string) => normalizeCompanyName(name);

type D = Record<string, unknown>;
/** イベントを 1 件適用する(副作用なし)。新しい種類のイベントを足すときは、ここだけ増やす。 */
export function apply(s: Invoice, e: StoredEvent): Invoice {
  const d = e.data as D;
  const base = { ...s, exists: true, updatedAt: e.at };
  switch (e.type) {
    case 'InvoiceReceived': return { ...base, status: 'received', fileId: d.fileId as string, fileName: d.fileName as string, receivedAt: e.at };
    case 'ExtractionCompleted': return { ...base, status: 'extracted', fields: d.fields as Fields, warnings: d.warnings as string[] };
    case 'ExtractionFailed': return { ...base, status: 'extraction_failed' };
    case 'FieldsCorrected': return { ...base, status: s.status === 'rejected' ? 'rejected' : 'extracted', fields: d.fields as Fields, warnings: d.warnings as string[] };
    case 'SubmittedForApproval': return { ...base, status: 'pending_approval', submittedBy: d.by as number, requiredApprovals: d.required as number, approvals: [], rejectedReason: null };
    case 'Approved': { const a = [...s.approvals, d.by as number]; return { ...base, approvals: a, status: a.length >= s.requiredApprovals ? 'approved' : 'pending_approval' }; }
    case 'Rejected': return { ...base, status: 'rejected', rejectedReason: d.reason as string, approvals: [] };
    case 'PaymentScheduled': return { ...base, status: 'payment_scheduled', payOn: d.payOn as string };
    case 'PaymentCompleted': return { ...base, status: 'paid', paidOn: d.paidOn as string };
    case 'Voided': return { ...base, status: 'void', voidReason: d.reason as string };
    default: return s;
  }
}
