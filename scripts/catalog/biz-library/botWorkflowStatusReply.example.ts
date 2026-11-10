import { answerBotWorkflowStatus } from './botWorkflowStatusReply';

export function run(s: { messages: Parameters<typeof answerBotWorkflowStatus>[0][]; job: NonNullable<Awaited<ReturnType<Parameters<typeof answerBotWorkflowStatus>[1]>>> }) {
  return Promise.all(s.messages.map((message) => answerBotWorkflowStatus(message, async () => s.job)));
}
