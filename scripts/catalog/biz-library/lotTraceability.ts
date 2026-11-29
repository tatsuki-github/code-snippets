/**
 * ロットの追跡（トレーサビリティ）。原材料のロットから製品のロット、出荷先までのつながりを記録し、不具合が見つかったときに
 * 「このロットを使った製品はどれで、どこへ出荷したか」（前向き）と「この製品はどの原材料のロットでできたか」（後ろ向き）を調べる。
 * 食品・医薬・部品・化学。循環を含むデータでも止まらない。外部ライブラリ不要。
 */
export type Production = { output: string; inputs: { lot: string; qty?: number }[]; at?: string };
export type Shipment = { lot: string; customer: string; qty?: number; at?: string };

export class LotGraph {
  private readonly consumedBy = new Map<string, Set<string>>(); // 材料ロット → それを使った製品ロット
  private readonly madeFrom = new Map<string, Set<string>>(); // 製品ロット → 使った材料ロット
  private readonly shipments = new Map<string, Shipment[]>();
  /** 製造の記録（出力ロットと、使った入力ロット）。同じ出力に複数回記録すると入力が追加される */
  addProduction(p: Production): void {
    if (!p.output || !p.inputs.length) throw new Error('出力ロットと入力ロットが必要です');
    for (const i of p.inputs) {
      (this.consumedBy.get(i.lot) ?? this.consumedBy.set(i.lot, new Set()).get(i.lot)!).add(p.output);
      (this.madeFrom.get(p.output) ?? this.madeFrom.set(p.output, new Set()).get(p.output)!).add(i.lot);
    }
  }
  addShipment(s: Shipment): void {
    if (!s.lot || !s.customer) throw new Error('ロットと出荷先が必要です');
    (this.shipments.get(s.lot) ?? this.shipments.set(s.lot, []).get(s.lot)!).push(s);
  }
  private walk(start: string, next: Map<string, Set<string>>): string[] {
    const seen = new Set<string>([start]);
    const queue = [start];
    for (let i = 0; i < queue.length; i++) for (const n of next.get(queue[i]!) ?? []) if (!seen.has(n)) { seen.add(n); queue.push(n); }
    return queue.slice(1).sort();
  }
  /** 前向き: このロットを（直接・間接に）使った製品ロットと、それらの出荷先（回収の対象） */
  forward(lot: string): { lots: string[]; shipments: Shipment[] } {
    const lots = this.walk(lot, this.consumedBy);
    const shipments = [lot, ...lots].flatMap((l) => this.shipments.get(l) ?? []);
    return { lots, shipments };
  }
  /** 後ろ向き: この製品ロットの、（直接・間接の）材料ロット。原因の調査の対象 */
  backward(lot: string): { lots: string[]; rawLots: string[] } {
    const lots = this.walk(lot, this.madeFrom);
    return { lots, rawLots: lots.filter((l) => !(this.madeFrom.get(l)?.size)) }; // さらに元がないもの = 原材料
  }
  /** 回収の範囲: 疑わしいロット（複数）から前向きに辿った、すべての製品ロットと出荷先（重複なし） */
  recallScope(suspect: string[]): { lots: string[]; customers: string[] } {
    const lots = new Set<string>(), customers = new Set<string>();
    for (const s of suspect) {
      const f = this.forward(s);
      lots.add(s);
      f.lots.forEach((l) => lots.add(l));
      f.shipments.forEach((x) => customers.add(x.customer));
    }
    return { lots: [...lots].sort(), customers: [...customers].sort() };
  }
}
