import { createServer } from 'node:http';
import { HttpError, asyncHandler, createApp, gracefulShutdown, valid, validate, z } from './expressApi';

const CreateUser = z.strictObject({ name: z.string().min(1).max(50), email: z.email() });
const users = new Map<string, { id: string; name: string; email: string }>();

const app = createApp({
  corsOrigins: ['https://app.example.com'],
  routes: (r) => {
    r.post('/api/users', validate('body', CreateUser), asyncHandler(async (_req, res) => {
      const input = valid<z.infer<typeof CreateUser>>(res, 'body');
      if ([...users.values()].some((u) => u.email === input.email)) throw new HttpError(409, 'email_taken', 'このメールアドレスは登録済みです');
      const user = { id: crypto.randomUUID(), ...input };
      users.set(user.id, user);
      res.status(201).json(user);
    }));
  },
});

const server = createServer(app).listen(Number(process.env.PORT ?? 3000));
const shutdown = gracefulShutdown(server, { timeoutMs: 15_000 });
process.on('SIGTERM', () => void shutdown().then(() => process.exit(0)));
