import { readFile } from 'node:fs/promises';
import { createMemoryState } from '@chat-adapter/state-memory';
import { Chat, Message, parseMarkdown, toPlainText, type Adapter } from 'chat';
import { answerBotWorkflowStatus } from './lib/botWorkflowStatusReply';

type Platform = 'discord' | 'telegram';
type Input = Parameters<typeof answerBotWorkflowStatus>[0] & { platform: Platform };
type Job = NonNullable<Awaited<ReturnType<Parameters<typeof answerBotWorkflowStatus>[1]>>>;
type Reply = { platform: Platform; text: string };
const BOT_NAME = 'workflow-status';

function fixtureAdapter(name: Platform, replies: Reply[]): Adapter<string> {
  const unsupported = (): never => { throw new Error('Operation unavailable in the fixture adapter'); };
  const channel = (threadId: string) => threadId.split(':').slice(0, 2).join(':');
  return {
    name, userName: BOT_NAME, channelIdFromThreadId: channel,
    encodeThreadId: (id) => name + ':' + id,
    decodeThreadId: (id) => id.slice(name.length + 1),
    initialize: async () => {},
    handleWebhook: async () => new Response(null, { status: 405 }),
    parseMessage: unsupported,
    renderFormatted: toPlainText,
    addReaction: unsupported, removeReaction: unsupported,
    deleteMessage: unsupported, editMessage: unsupported,
    startTyping: async () => {},
    fetchMessages: async () => ({ messages: [] }),
    fetchThread: async (id) => ({ id, channelId: channel(id), metadata: {} }),
    postMessage: async (threadId, text) => {
      if (typeof text !== 'string') throw new TypeError('Expected a plain-text reply');
      replies.push({ platform: name, text });
      return { id: String(replies.length), threadId, raw: text };
    },
  };
}

export async function run(s: { messages: Input[]; job: Job }) {
  const replies: Reply[] = [];
  const adapters = { discord: fixtureAdapter('discord', replies), telegram: fixtureAdapter('telegram', replies) };
  const workspaces = new Map<string, string>();
  const chat = new Chat({ userName: BOT_NAME, adapters, state: createMemoryState(), logger: 'silent' });
  chat.onNewMention(async (thread, message) => {
    const text = await answerBotWorkflowStatus({
      text: message.text,
      actor: message.author.userId,
      bot: message.author.isBot !== false,
      workspace: workspaces.get(thread.id) ?? '',
    }, async (id) => s.job.id === id ? s.job : null);
    if (text !== null) await thread.post(text);
  });
  await chat.initialize();
  try {
    for (const [index, input] of s.messages.entries()) {
      if (!Object.hasOwn(adapters, input.platform) || !input.workspace || !input.actor ||
          typeof input.bot !== 'boolean' || typeof input.text !== 'string') throw new TypeError('Invalid bot status request');
      const adapter = adapters[input.platform];
      const threadId = adapter.encodeThreadId(encodeURIComponent(input.workspace) + ':demo');
      workspaces.set(threadId, input.workspace);
      const message = new Message({
        id: 'fixture-' + index,
        threadId,
        text: input.text,
        formatted: parseMarkdown(input.text),
        author: { userId: input.actor, userName: input.actor, fullName: input.actor, isBot: input.bot, isMe: false },
        isMention: true,
        attachments: [],
        metadata: { dateSent: new Date(0), edited: false },
        raw: null,
      });
      await chat.processMessage(adapter, threadId, message);
      await chat.processMessage(adapter, threadId, message);
    }
    return replies;
  } finally {
    await chat.shutdown();
  }
}

async function main() {
  const path = process.argv[2] ?? 'samples/scenario.json';
  const result = await run(JSON.parse(await readFile(path, 'utf8')));
  process.stdout.write(JSON.stringify(result, null, 2) + '\n');
}

main().catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : String(error));
  process.exitCode = 1;
});
