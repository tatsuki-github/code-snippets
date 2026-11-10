import { authorizeA2ATaskInput } from './a2aTaskInputResume';

export function run(s: { waiting: Parameters<typeof authorizeA2ATaskInput>[0]; reply: Parameters<typeof authorizeA2ATaskInput>[1] }) {
  return authorizeA2ATaskInput(s.waiting, s.reply);
}
