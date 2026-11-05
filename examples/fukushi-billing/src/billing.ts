import { allocate, divideRound, money } from './lib/money';

/**
 * 月次請求の計算と検証（純粋関数）。ここにある料率・丸め・検証ルールは「想定」であり、実際の制度（報酬告示・国保連の仕様）に合わせて
 * 事業所・顧問の確認を受けること。費用額 = 単位数の合計 × 単価（1 円未満切り捨て）、利用者負担 = min(費用額 × 負担割合, 上限額)。
 */
export type Master = { code: string; name: string; units: number; kind: 'base' | 'addition'; valid_from: string; valid_to: string | null };
export type RecipientInfo = { id: number; certNo: string; municipality: string; decisionFrom: string; decisionTo: string; copayLimitYen: number; status: 'active' | 'ended' };
export type RecordIn = { recipientId: number; date: string; code: string };
export type Issue = { recipientId: number | null; level: 'error' | 'warning'; code: string; message: string };
export type Line = { recipientId: number; date: string; code: string; units: number; amountYen: number; copayYen: number; claimYen: number };
export type RecipientTotal = { recipientId: number; units: number; amountYen: number; copayYen: number; claimYen: number };

export function monthBounds(month: string): { from: string; to: string } {
  const m = /^(\d{4})-(0[1-9]|1[0-2])$/.exec(month);
  if (!m) throw new RangeError('month must be YYYY-MM');
  return { from: `${month}-01`, to: `${month}-${String(new Date(Date.UTC(+m[1]!, +m[2]!, 0)).getUTCDate()).padStart(2, '0')}` };
}

export function buildBilling(i: { month: string; recipients: ReadonlyMap<number, RecipientInfo>; records: readonly RecordIn[]; master: ReadonlyMap<string, Master>; unitPriceMilli: number; copayPercent: number }) {
  const { from, to } = monthBounds(i.month);
  const issues: Issue[] = [];
  const err = (recipientId: number | null, code: string, message: string) => issues.push({ recipientId, level: 'error', code, message });
  const warn = (recipientId: number | null, code: string, message: string) => issues.push({ recipientId, level: 'warning', code, message });
  const lines: Line[] = [];
  const totals: RecipientTotal[] = [];

  const byRecipient = new Map<number, RecordIn[]>();
  for (const r of i.records) { const l = byRecipient.get(r.recipientId) ?? []; l.push(r); byRecipient.set(r.recipientId, l); }

  for (const [rid, recs] of [...byRecipient].sort((a, b) => a[0] - b[0])) {
    const rec = i.recipients.get(rid);
    if (!rec) { err(rid, 'unknown_recipient', `利用者 ${rid} が存在しません`); continue; }
    if (!/^\d{10}$/.test(rec.certNo)) err(rid, 'bad_cert_no', '受給者証番号が10桁の数字ではありません');
    if (!/^\d{6}$/.test(rec.municipality)) err(rid, 'bad_municipality', '支給決定市町村番号が6桁の数字ではありません');
    if (rec.status === 'ended') warn(rid, 'recipient_ended', '利用終了の利用者に実績があります');
    const seen = new Set<string>();
    const ok: { date: string; code: string; units: number; kind: 'base' | 'addition' }[] = [];
    for (const r of [...recs].sort((a, b) => a.date.localeCompare(b.date) || a.code.localeCompare(b.code))) {
      const key = `${r.date}|${r.code}`;
      if (seen.has(key)) { err(rid, 'duplicate', `${r.date} ${r.code} が重複しています`); continue; }
      seen.add(key);
      const m = i.master.get(r.code);
      if (!m) { err(rid, 'unknown_code', `${r.date}: サービスコード ${r.code} がマスタにありません`); continue; }
      if (r.date < m.valid_from || (m.valid_to !== null && r.date > m.valid_to)) { err(rid, 'code_out_of_period', `${r.date}: ${r.code} は適用期間外です`); continue; }
      if (r.date < rec.decisionFrom || r.date > rec.decisionTo) { err(rid, 'out_of_decision', `${r.date}: 支給決定期間（${rec.decisionFrom}〜${rec.decisionTo}）の外です`); continue; }
      if (r.date < from || r.date > to) { err(rid, 'out_of_month', `${r.date}: 請求月の外です`); continue; }
      ok.push({ date: r.date, code: r.code, units: m.units, kind: m.kind });
    }
    const bases = ok.filter((x) => x.kind === 'base');
    if (bases.length > 1) warn(rid, 'multiple_base', `基本のサービスが ${bases.length} 件あります。月に1回のものか確認してください`);
    if (bases.length === 0 && ok.length > 0) err(rid, 'addition_without_base', '加算だけで、基本のサービスの実績がありません');
    if (ok.length === 0) continue;

    // 費用額は利用者ごとの単位数の合計で計算し（1 円未満切り捨て）、行へは単位数で按分して行の合計と一致させる
    const units = ok.reduce((a, x) => a + x.units, 0);
    const amount = divideRound(units * i.unitPriceMilli, 1000, 'floor');
    const copay = Math.min(divideRound(amount * i.copayPercent, 100, 'floor'), rec.copayLimitYen);
    const ratios = ok.map((x) => x.units);
    const amounts = allocate(money(amount, 'JPY'), ratios), copays = allocate(money(copay, 'JPY'), ratios);
    ok.forEach((x, n) => lines.push({ recipientId: rid, date: x.date, code: x.code, units: x.units, amountYen: amounts[n]!.amount, copayYen: copays[n]!.amount, claimYen: amounts[n]!.amount - copays[n]!.amount }));
    totals.push({ recipientId: rid, units, amountYen: amount, copayYen: copay, claimYen: amount - copay });
  }

  // 請求漏れの候補: 支給決定期間が請求月にかかる利用中の利用者で、実績が1件もない
  for (const r of i.recipients.values()) {
    if (r.status === 'active' && r.decisionFrom <= to && r.decisionTo >= from && !byRecipient.has(r.id)) warn(r.id, 'no_record', 'この月の実績がありません（請求漏れの可能性）');
  }
  return {
    lines, issues, totals,
    summary: { recipients: totals.length, totalYen: totals.reduce((a, t) => a + t.amountYen, 0), claimYen: totals.reduce((a, t) => a + t.claimYen, 0), errors: issues.filter((x) => x.level === 'error').length, warnings: issues.filter((x) => x.level === 'warning').length },
  };
}
