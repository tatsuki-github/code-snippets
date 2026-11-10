import { parseXml, type XmlNode } from './xmlLite';

export type DmarcSummary = {
  reportId: string;
  domain: string;
  beginEpoch: number;
  endEpoch: number;
  total: number;
  aligned: number;
  unaligned: number;
  disposition: Record<'none' | 'pass' | 'quarantine' | 'reject', number>;
};

function one(parent: XmlNode, name: string): XmlNode {
  const matching = parent.children.filter((node) => node.name === name && node.ns === parent.ns);
  if (matching.length !== 1) throw new SyntaxError(`DMARC の ${name} が 1 件必要です`);
  return matching[0];
}

function text(parent: XmlNode, name: string): string {
  const node = one(parent, name);
  if (!node.text || node.children.length > 0) throw new SyntaxError(`DMARC の ${name} が不正です`);
  return node.text;
}

function count(parent: XmlNode, name: string): number {
  const raw = text(parent, name);
  const value = Number(raw);
  if (!/^\+?\d+$/.test(raw) || !Number.isSafeInteger(value)) throw new RangeError(`DMARC の ${name} が不正です`);
  return value;
}

/** 1 レポート内のメッセージ数を、アラインメントと適用された disposition の軸で集計する。 */
export function summarizeDmarcAggregate(xml: string): DmarcSummary {
  const root = parseXml(xml);
  if (root.name !== 'feedback' || !['', 'urn:ietf:params:xml:ns:dmarc-2.0'].includes(root.ns)) {
    throw new SyntaxError('DMARC 集計レポートの feedback 要素が必要です');
  }
  const metadata = one(root, 'report_metadata');
  const range = one(metadata, 'date_range');
  const beginEpoch = count(range, 'begin');
  const endEpoch = count(range, 'end');
  if (beginEpoch > endEpoch) throw new RangeError('DMARC レポートの期間が逆転しています');
  const disposition = { none: 0, pass: 0, quarantine: 0, reject: 0 };
  let total = 0;
  let aligned = 0;
  const records = root.children.filter((node) => node.name === 'record' && node.ns === root.ns);
  if (records.length === 0) throw new SyntaxError('DMARC の record がありません');
  for (const record of records) {
    const row = one(record, 'row');
    const messages = count(row, 'count');
    const policy = one(row, 'policy_evaluated');
    const action = text(policy, 'disposition');
    const dkim = text(policy, 'dkim');
    const spf = text(policy, 'spf');
    if (action !== 'none' && action !== 'pass' && action !== 'quarantine' && action !== 'reject') {
      throw new RangeError('DMARC の disposition が不明です');
    }
    if (![dkim, spf].every((value) => value === 'pass' || value === 'fail')) throw new RangeError('DMARC のアラインメント結果が不明です');
    total += messages;
    if (!Number.isSafeInteger(total)) throw new RangeError('DMARC の合計が整数範囲を超えています');
    if (dkim === 'pass' || spf === 'pass') aligned += messages;
    disposition[action] += messages;
  }
  return {
    reportId: text(metadata, 'report_id'), domain: text(one(root, 'policy_published'), 'domain'),
    beginEpoch, endEpoch, total, aligned, unaligned: total - aligned, disposition,
  };
}
