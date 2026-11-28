// マネージド ID で Azure OpenAI を呼ぶ例（Cognitive Services OpenAI User ロールを付与しておく）。
import { createServer } from 'node:http';
import { DefaultAzureCredential } from '@azure/identity';
import { chat, ContentFilteredError, createAzureOpenAIClient, streamChatText } from './azureOpenAI';

const client = createAzureOpenAIClient({
  endpoint: process.env.AZURE_OPENAI_ENDPOINT!, // https://<resource>.openai.azure.com
  deployment: process.env.AZURE_OPENAI_DEPLOYMENT!, // 例: gpt-4o-mini
  apiVersion: process.env.AZURE_OPENAI_API_VERSION ?? '2024-10-21',
  credential: new DefaultAzureCredential(),
  maxRetries: 3,
  timeoutMs: 60_000,
});

// 1) 1 回で返す
const { text, usage } = await chat(client, [
  { role: 'system', content: 'あなたは社内ヘルプデスクです。簡潔に答えます。' },
  { role: 'user', content: 'VPN に接続できません。' },
], { maxTokens: 400 });
console.log(text, usage);

// 2) ストリーミング（SSE で画面へ流す）。クライアントが切断したら中断する
createServer(async (req, res) => {
  const ac = new AbortController();
  req.on('close', () => ac.abort());
  res.writeHead(200, { 'content-type': 'text/event-stream; charset=utf-8', 'cache-control': 'no-cache' });
  try {
    for await (const delta of streamChatText(client, [{ role: 'user', content: '自己紹介して' }], { signal: ac.signal })) {
      res.write(`data: ${JSON.stringify({ delta })}\n\n`);
    }
    res.end('data: [DONE]\n\n');
  } catch (e) {
    res.end(`data: ${JSON.stringify({ error: e instanceof ContentFilteredError ? e.message : '生成に失敗しました' })}\n\n`);
  }
}).listen(3000);
