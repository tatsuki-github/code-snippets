import { selectAcceptLanguage } from './acceptLanguage';

type Queue = { id: string; locale: string; enabled: boolean; backlog: number };

export function selectChatLocaleQueue(header: string | null, queues: readonly Queue[]) {
  const ids = new Set<string>();
  for (const queue of queues) {
    if (!queue.id || ids.has(queue.id) || typeof queue.enabled !== 'boolean' ||
        !Number.isSafeInteger(queue.backlog) || queue.backlog < 0) throw new TypeError('Invalid support queue');
    ids.add(queue.id);
  }
  const languages = [...new Set(queues.map(({ locale }) => locale))];
  const preferred = selectAcceptLanguage(header, languages);
  if (!preferred) return { kind: 'triage', locale: null } as const;
  const queue = queues.filter((entry) => entry.enabled && entry.locale === preferred)
    .sort((a, b) => a.backlog - b.backlog || (a.id < b.id ? -1 : 1))[0];
  return queue ? { kind: 'queue', locale: preferred, queue: queue.id } as const : { kind: 'triage', locale: preferred } as const;
}
