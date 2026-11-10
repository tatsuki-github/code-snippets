import { createHash } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { planHttpByteRange } from './lib/httpByteRange';
import { serve } from './lib/nodeServer';

type Probe = { method: 'GET' | 'HEAD'; range?: string; ifRange?: string };

async function run(path = process.argv[2] ?? 'samples/scenario.json') {
  const input = JSON.parse(await readFile(path, 'utf8')) as { content: string; probes: Probe[] };
  const bytes = new TextEncoder().encode(input.content);
  const etag = '"' + createHash('sha256').update(bytes).digest('hex') + '"';
  const server = await serve({
    fetch(request) {
      if (new URL(request.url).pathname !== '/media') return new Response(null, { status: 404 });
      if (request.method !== 'GET' && request.method !== 'HEAD') {
        return new Response(null, { status: 405, headers: { allow: 'GET, HEAD' } });
      }
      const { status, headers, start, endExclusive, sendBody } = planHttpByteRange({
        length: bytes.byteLength, method: request.method,
        range: request.headers.get('range'), ifRange: request.headers.get('if-range'), etag,
      });
      return new Response(sendBody ? bytes.subarray(start, endExclusive) : null, {
        status, headers: { ...headers, 'content-type': 'application/octet-stream' },
      });
    },
  }, { port: 0, hostname: '127.0.0.1' });
  try {
    const results = [];
    for (const { method, range, ifRange } of input.probes) {
      const headers = new Headers();
      if (range !== undefined) headers.set('range', range);
      if (ifRange !== undefined) headers.set('if-range', ifRange === 'current' ? etag : ifRange);
      const response = await fetch(`http://127.0.0.1:${server.port}/media`, {
        method, headers, signal: AbortSignal.timeout(5000),
      });
      results.push({
        method, status: response.status,
        contentLength: response.headers.get('content-length'),
        contentRange: response.headers.get('content-range'),
        bodyHex: Buffer.from(await response.arrayBuffer()).toString('hex'),
      });
    }
    return results;
  } finally {
    await server.close();
  }
}

run().then((result) => {
  process.stdout.write(JSON.stringify(result, null, 2) + '\n');
}).catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : String(error));
  process.exitCode = 1;
});
