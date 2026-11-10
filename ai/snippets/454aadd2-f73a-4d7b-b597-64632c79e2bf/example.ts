import { recoverBotThread } from './botThreadRehydrate';

export function run(s: { saved: Parameters<typeof recoverBotThread>[1]; now: number }) {
  return recoverBotThread({ adapter: 'discord', workspace: 'a', thread: 't1' }, s.saved, 2, s.now);
}
