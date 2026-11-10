type Waiting = { task: string; context: string; owner: string; revision: number; state: string; request: string };
type Reply = { task: string; context: string; actor: string; revision: number; request: string; text: string };

export function authorizeA2ATaskInput(waiting: Waiting, reply: Reply) {
  if (!waiting.task || !waiting.context || !waiting.owner || !waiting.request ||
      !Number.isSafeInteger(waiting.revision) || waiting.revision < 1) throw new TypeError('Invalid A2A wait state');
  if (waiting.state !== 'input-required' || waiting.task !== reply.task || waiting.context !== reply.context ||
      waiting.owner !== reply.actor || waiting.revision !== reply.revision || waiting.request !== reply.request) {
    throw new TypeError('Stale or unauthorized A2A input');
  }
  if (typeof reply.text !== 'string' || !reply.text.trim() || reply.text.length > 4000) throw new TypeError('Invalid A2A input text');
  return { key: JSON.stringify([waiting.task, waiting.request, waiting.revision]), text: reply.text };
}
