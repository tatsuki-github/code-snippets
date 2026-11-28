/**
 * 不正検知のベロシティ（短時間の回数・金額の急増）ルール。同じカード・IP・端末・メールからの
 * 試行を時間窓で数え、しきい値を超えたら判定を返す。外部ライブラリ不要。メモリ版（単一プロセス）。
 */
export type VelocityRule = {
  name: string;
  /** 数える単位（'card' | 'ip' | 'device' など。イベントの keys から選ぶ） */
  by: string;
  windowMs: number;
  /** 窓内の最大回数 */
  maxCount?: number;
  /** 窓内の最大合計金額 */
  maxAmount?: number;
  /** 窓内の異なる値の最大数（例: 同じ IP から試されたカード数） */
  maxDistinct?: { field: string; max: number };
  action: 'review' | 'block';
};
export type VelocityEvent = { ts: number; keys: Record<string, string>; amount?: number; attrs?: Record<string, string> };
export type Hit = { rule: string; action: 'review' | 'block'; reason: string };

export class VelocityChecker {
  private readonly log = new Map<string, VelocityEvent[]>();
  constructor(private readonly rules: VelocityRule[]) {
    for (const r of rules) if (!(r.windowMs > 0) || (r.maxCount === undefined && r.maxAmount === undefined && !r.maxDistinct)) throw new RangeError(`ルールが不正です: ${r.name}`);
  }
  /** 新しいイベントを判定して記録する。block が 1 つでもあれば全体を block にする */
  check(ev: VelocityEvent): { decision: 'allow' | 'review' | 'block'; hits: Hit[] } {
    const hits: Hit[] = [];
    for (const r of this.rules) {
      const id = ev.keys[r.by];
      if (!id) continue;
      const bucket = `${r.name}\u0000${id}`;
      const past = (this.log.get(bucket) ?? []).filter((e) => e.ts > ev.ts - r.windowMs && e.ts <= ev.ts);
      const window = [...past, ev]; // 新しいイベントを含めて数える
      const count = window.length, amount = window.reduce((a, e) => a + (e.amount ?? 0), 0);
      if (r.maxCount !== undefined && count > r.maxCount) hits.push({ rule: r.name, action: r.action, reason: `${count} 回 > ${r.maxCount} 回` });
      else if (r.maxAmount !== undefined && amount > r.maxAmount) hits.push({ rule: r.name, action: r.action, reason: `合計 ${amount} > ${r.maxAmount}` });
      else if (r.maxDistinct) {
        const d = new Set(window.map((e) => e.attrs?.[r.maxDistinct!.field]).filter(Boolean)).size;
        if (d > r.maxDistinct.max) hits.push({ rule: r.name, action: r.action, reason: `${r.maxDistinct.field} が ${d} 種類 > ${r.maxDistinct.max}` });
      }
      this.log.set(bucket, window);
    }
    return { decision: hits.some((h) => h.action === 'block') ? 'block' : hits.length ? 'review' : 'allow', hits };
  }
  /** 古い記録を捨てる（定期的に呼ぶ） */
  prune(now: number): void {
    const longest = Math.max(...this.rules.map((r) => r.windowMs));
    for (const [k, v] of this.log) {
      const kept = v.filter((e) => e.ts > now - longest);
      if (kept.length) this.log.set(k, kept);
      else this.log.delete(k);
    }
  }
}
