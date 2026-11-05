import { readSse } from './sse';

const res = await fetch('https://example.com/stream');
for await (const msg of readSse(res.body!)) {
  if (msg.data === '[DONE]') break;
  console.log(msg.event, JSON.parse(msg.data));
}
