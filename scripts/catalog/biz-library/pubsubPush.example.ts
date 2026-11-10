import { readPubSubPush, type WrappedPush } from './pubsubPush';

export function run(s: { push: WrappedPush; expectedSubscription: string }) {
  const message = readPubSubPush(s.push, s.expectedSubscription);
  return {
    id: message?.messageId,
    text: message && new TextDecoder('utf-8', { fatal: true }).decode(message.bytes),
    otherSubscription: readPubSubPush(s.push, 'projects/fixture/subscriptions/other'),
  };
}
