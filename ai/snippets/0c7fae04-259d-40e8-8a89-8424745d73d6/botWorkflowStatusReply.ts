type Message = { text: string; workspace: string; actor: string; bot: boolean };
type Status = { id: string; workspace: string; owner: string; phase: 'queued' | 'running' | 'done' | 'failed' };

export async function answerBotWorkflowStatus(message: Message, lookup: (id: string) => Promise<Status | null>) {
  if (!message.workspace || !message.actor || typeof message.bot !== 'boolean' || typeof message.text !== 'string' || message.text.length > 2000) {
    throw new TypeError('Invalid bot status request');
  }
  if (message.bot) return null;
  const match = /^status[ \t]+([A-Za-z0-9_-]{1,64})$/i.exec(message.text.trim());
  if (!match) return '使い方: status 実行ID';
  const status = await lookup(match[1]);
  if (!status || status.id !== match[1] || status.workspace !== message.workspace || status.owner !== message.actor) return 'この実行は参照できません。';
  if (!['queued', 'running', 'done', 'failed'].includes(status.phase)) throw new TypeError('Invalid persisted workflow status');
  return status.id + ': ' + status.phase;
}
