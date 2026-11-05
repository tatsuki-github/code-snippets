// 開発・結合確認用の Anthropic API 互換のダミーサーバー（費用ゼロ）。ANTHROPIC_BASE_URL=http://127.0.0.1:3999 で使う。
// お客様役は定型の返答をゆっくりストリームし、採点は基準 ID に応じた固定のスコアを返す。本物のモデルの品質確認には使えない。
import { createServer } from 'node:http';

const port = Number(process.env.FAKE_PORT ?? 3999);
const replies = ['はい、', '返金の件なんですが、', 'いつ頃になりますか？'];
const sse = (res, ev) => res.write(`event: ${ev.type}\ndata: ${JSON.stringify(ev)}\n\n`);

createServer((req, res) => {
  let raw = '';
  req.on('data', (c) => (raw += c));
  req.on('end', async () => {
    const body = JSON.parse(raw || '{}');
    const system = typeof body.system === 'string' ? body.system : '';
    if (body.stream) {
      res.writeHead(200, { 'content-type': 'text/event-stream' });
      sse(res, { type: 'message_start', message: { usage: { input_tokens: 120, output_tokens: 1 } } });
      let closed = false;
      res.on('close', () => (closed = true));
      for (const r of replies) {
        if (closed) return; // クライアント（アプリ）が切断したら生成も止まる
        sse(res, { type: 'content_block_delta', index: 0, delta: { type: 'text_delta', text: r } });
        await new Promise((ok) => setTimeout(ok, 150));
      }
      sse(res, { type: 'message_delta', delta: { stop_reason: 'end_turn' }, usage: { output_tokens: 40 } });
      return res.end();
    }
    const user = body.messages?.at(-1)?.content ?? '';
    let text = '資料に基づく案内です[1]。';
    if (system.includes('採点者')) {
      const ids = JSON.parse(/## 採点基準\n(.*)\n\n## 通話記録/s.exec(user)?.[1] ?? '[]').map((r) => r.id);
      const evidence = (/研修生: (.{1,20})/.exec(user)?.[1] ?? '').trim();
      text = JSON.stringify({ items: ids.map((id, i) => ({ id, score: 3 + (i % 2), evidence, comment: 'ダミーの採点です' })), summary: 'ダミーサーバーによる採点です', strengths: ['挨拶'], improvements: ['確認'] });
    }
    res.writeHead(200, { 'content-type': 'application/json' });
    res.end(JSON.stringify({ id: 'msg_fake', type: 'message', role: 'assistant', model: body.model, content: [{ type: 'text', text }], stop_reason: 'end_turn', usage: { input_tokens: 400, output_tokens: 120 } }));
  });
}).listen(port, '127.0.0.1', () => console.log(`fake anthropic on :${port}`));
