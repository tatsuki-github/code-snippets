import { addLogContext, createLogger, withLogContext } from './structuredLogger';

const logger = createLogger({ level: process.env.LOG_LEVEL === 'debug' ? 'debug' : 'info', base: { service: 'billing-api', version: '1.4.0' } });
const db = logger.child({ component: 'db' });

async function handle(req: Request) {
  // リクエストごとに文脈を作る。中で呼ぶ関数は logger を受け取らなくても requestId 付きで出せる
  return withLogContext({ requestId: req.headers.get('x-request-id') ?? crypto.randomUUID(), path: new URL(req.url).pathname }, async () => {
    addLogContext({ userId: 'user_42' }); // 認証の後で足す
    db.debug('query', { sql: 'SELECT * FROM invoices WHERE id = ?' });
    logger.info('invoice created', { invoiceId: 'INV-0042', amount: 12000, card: { cardNumber: '4242424242424242' } });
    try {
      throw new Error('mail server timeout', { cause: new Error('ETIMEDOUT') });
    } catch (e) {
      logger.error('failed to send invoice mail', e as Error);
    }
  });
}

await handle(new Request('https://api.example.com/invoices', { headers: { 'x-request-id': 'req-1' } }));
// {"service":"billing-api","version":"1.4.0","requestId":"req-1","path":"/invoices","userId":"user_42","invoiceId":"INV-0042","amount":12000,"card":{"cardNumber":"[REDACTED]"},"time":"…","level":"info","msg":"invoice created"}
