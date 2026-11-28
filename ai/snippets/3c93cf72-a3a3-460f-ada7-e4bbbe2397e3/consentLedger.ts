/**
 * 同意の履歴台帳（利用規約・プライバシーポリシー・Cookie・マーケティング通知）。誰が・どの版に・いつ・どう同意したかを
 * 追記だけで残し、現在の同意状態と「再同意が必要な文書」を出す。撤回も履歴に残す。外部ライブラリ不要。
 */
export type ConsentEvent = {
  userId: string;
  document: string; // 'terms' | 'privacy' | 'cookie-marketing' など
  version: string; // '2026-04-01' や 'v3'
  action: 'accept' | 'withdraw';
  at: string; // ISO 8601
  method?: string; // 'checkbox' | 'banner' | 'api' など
  ip?: string;
};
export type Requirement = { document: string; version: string; mandatory: boolean };
export class ConsentError extends Error {}

export class ConsentLedger {
  private readonly events: ConsentEvent[] = [];
  /** 追記のみ。同じ人・文書で時刻が戻る記録は拒否する（履歴の改ざん・順序の乱れを防ぐ） */
  record(e: ConsentEvent): void {
    if (!e.userId || !e.document || !e.version || Number.isNaN(Date.parse(e.at))) throw new ConsentError('記録が不正です');
    const last = this.latestEvent(e.userId, e.document);
    if (last && Date.parse(e.at) < Date.parse(last.at)) throw new ConsentError('時刻が直前の記録より前です');
    this.events.push({ ...e });
  }
  private latestEvent(userId: string, document: string, asOf?: string) {
    const t = asOf ? Date.parse(asOf) : Infinity;
    return [...this.events].reverse().find((e) => e.userId === userId && e.document === document && Date.parse(e.at) <= t);
  }
  /** 時点 asOf（既定は現在）で有効な同意の版。同意していない・撤回済みなら null */
  acceptedVersion(userId: string, document: string, asOf?: string): string | null {
    const e = this.latestEvent(userId, document, asOf);
    return e && e.action === 'accept' ? e.version : null;
  }
  /** 現行の要件に対して、再同意（または初回同意）が必要な文書 */
  pending(userId: string, required: Requirement[]): Requirement[] {
    return required.filter((r) => this.acceptedVersion(userId, r.document) !== r.version);
  }
  /** 必須の文書がすべて現行の版で同意済みか（任意の文書は問わない） */
  canProceed(userId: string, required: Requirement[]): boolean {
    return this.pending(userId, required).every((r) => !r.mandatory);
  }
  /** 監査用: 利用者の全履歴（古い順） */
  history(userId: string): ConsentEvent[] {
    return this.events.filter((e) => e.userId === userId).map((e) => ({ ...e }));
  }
}
