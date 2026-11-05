import { streamClaude } from './claudeStream';

// サーバー側で受けた差分を、そのまま SSE や ReadableStream でブラウザへ流す
const stream = streamClaude({ model: 'claude-sonnet-5-5', max_tokens: 1024, messages: [{ role: 'user', content: '自己紹介して' }] }, { apiKey: process.env.ANTHROPIC_API_KEY ?? '' });
let result = await stream.next();
while (!result.done) {
  process.stdout.write(result.value); // 差分テキスト
  result = await stream.next();
}
console.log('\n', result.value.stopReason, result.value.usage);
