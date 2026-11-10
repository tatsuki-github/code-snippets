import { sendLinePushWithRetry } from './linePushRetry';

const firstAttemptAt = Date.now();
console.log(await sendLinePushWithRetry({
  to: 'demo-user', text: '通知', retryKey: '123e4567-e89b-12d3-a456-426614174000', firstAttemptAt,
}, 'demo-token', { fetchImpl: async () => new Response('{}', { status: 200 }) }));
