export type BarcodeScan = { eventId: string; barcode: string };
export type ScanAudit = {
  complete: boolean;
  accepted: string[];
  missing: string[];
  duplicate: BarcodeScan[];
  unexpected: BarcodeScan[];
  replayed: number;
};

const label = (value: unknown): value is string => typeof value === 'string' && value.length > 0 && value.trim() === value;

/** 個体ごとに異なるバーコードを出荷・入荷リストと照合する。同じイベントの再送は一度だけ数える。 */
export function auditBarcodeScans(expected: readonly string[], scans: readonly BarcodeScan[]): ScanAudit {
  if (!Array.isArray(expected) || expected.length === 0 || !Array.isArray(scans)) {
    throw new TypeError('予定バーコードとスキャンの配列が必要です');
  }
  const pending = new Set<string>();
  for (const barcode of expected) {
    if (!label(barcode) || pending.has(barcode)) throw new TypeError('予定バーコードが不正または重複しています');
    pending.add(barcode);
  }
  const accepted = new Set<string>();
  const events = new Map<string, string>();
  const duplicate: BarcodeScan[] = [];
  const unexpected: BarcodeScan[] = [];
  let replayed = 0;
  for (const scan of scans) {
    if (!label(scan?.eventId) || !label(scan?.barcode)) throw new TypeError('スキャンに eventId と barcode が必要です');
    const { eventId, barcode } = scan;
    const previous = events.get(eventId);
    if (previous !== undefined) {
      if (previous !== barcode) throw new Error(`eventId の内容が一致しません: ${eventId}`);
      replayed++;
      continue;
    }
    events.set(eventId, barcode);
    if (pending.delete(barcode)) accepted.add(barcode);
    else if (accepted.has(barcode)) duplicate.push({ eventId, barcode });
    else unexpected.push({ eventId, barcode });
  }
  return {
    complete: pending.size === 0 && duplicate.length === 0 && unexpected.length === 0,
    accepted: [...accepted], missing: [...pending], duplicate, unexpected, replayed,
  };
}
