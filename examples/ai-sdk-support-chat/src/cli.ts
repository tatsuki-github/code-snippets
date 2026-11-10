import { readFile } from 'node:fs/promises';
import { simulateReadableStream } from 'ai';
import { MockLanguageModelV4 } from 'ai/test';
import { answerSupportWithSdk } from './sdk';

export function run(s: { question: string; answer: unknown }) {
  const encoded = JSON.stringify(s.answer) ?? 'null';
  const model = new MockLanguageModelV4({
    doStream: async () => ({
      stream: simulateReadableStream({
        chunks: [
          { type: 'text-start', id: 'reply' },
          { type: 'text-delta', id: 'reply', delta: encoded.slice(0, 8) },
          { type: 'text-delta', id: 'reply', delta: encoded.slice(8) },
          { type: 'text-end', id: 'reply' },
          {
            type: 'finish', finishReason: { unified: 'stop', raw: undefined }, logprobs: undefined,
            usage: {
              inputTokens: { total: 100, noCache: 100, cacheRead: undefined, cacheWrite: undefined },
              outputTokens: { total: 30, text: 30, reasoning: undefined },
            },
          },
        ],
      }),
    }),
  });
  return answerSupportWithSdk({ tenant: 'store-a', question: s.question }, {
    model,
    retrieve: async () => [
      { id: 'delivery', tenant: 'store-a', text: '発送は通常2営業日以内です。' },
      { id: 'foreign', tenant: 'store-b', text: '他店舗の資料' },
    ],
  });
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
