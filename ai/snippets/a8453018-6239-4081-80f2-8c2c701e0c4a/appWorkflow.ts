/**
 * 承認フローの遷移の判定と、通知の文面（appRuntime が使う）。どちらもデータベースに触れない純粋な関数。
 */
import type { Transition, Workflow } from './appSpec';

/** いまの状態・役割で実行できる遷移。 */
export function availableTransitions(wf: Workflow, state: string | null, role: string): Transition[] {
  return state === null ? [] : wf.transitions.filter((t) => t.from.includes(state) && t.roles.includes(role));
}

/** テンプレートの {{名前}} を差し込む。未知の名前は空、制御文字は除き、500 文字までにする。 */
export function renderTemplate(template: string, vars: Record<string, string | number | null | undefined>): string {
  const out = template.replace(/\{\{\s*([a-z][a-z0-9_]*)\s*\}\}/g, (_, k: string) => String(vars[k] ?? ''));
  return [...out.replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g, '')].slice(0, 500).join('');
}

/** テンプレートに使われている {{名前}} の一覧。 */
export const placeholders = (template: string): string[] => [...template.matchAll(/\{\{\s*([^}\s]*)\s*\}\}/g)].map((m) => m[1]!);
