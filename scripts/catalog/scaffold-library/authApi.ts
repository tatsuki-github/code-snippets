import { HttpError, json, readJson, type App, type Ctx, type Middleware } from './httpApp';
import { signJwt, verifyJwt } from './jwt';
import { hashPassword, verifyPassword } from './passwordHash';
import { parseOrThrow, v } from './validateInput';

/** メール+パスワードの認証 API（登録・ログイン・本人情報）と、認証/ロール確認ミドルウェア。アクセストークンは短命の JWT。 */
/** ロール名は案件ごとに決める（例: 'owner' | 'staff'）。既定は 'member' | 'admin'。 */
export type Role = string;
export type User = { id: string; email: string; passwordHash: string; role: Role };
export interface UserStore {
  findByEmail(email: string): Promise<User | null>;
  findById(id: string): Promise<User | null>;
  /** メールが既に使われていれば 'email_taken'（DB の一意制約で保証すること）。 */
  create(u: { email: string; passwordHash: string; role: Role }): Promise<User | 'email_taken'>;
}
export type SecondFactor = {
  /** このユーザーに二要素認証を求めるか。 */
  required(user: User): boolean | Promise<boolean>;
  /** ワンタイムコードの検証（TOTP など）。 */
  verify(user: User, code: string): boolean | Promise<boolean>;
};
export type AuthOptions = {
  users: UserStore; jwtSecret: string; accessTtlSec?: number; issuer?: string; maxFailures?: number; lockMs?: number; now?: () => number;
  /** 自己登録時のロール（既定 'member'）。 */
  defaultRole?: Role;
  /** false にすると /register を登録しない（管理者が作成する業務システム向け。既定 true）。 */
  allowRegistration?: boolean;
  /** 指定すると、パスワード確認後にコード（otp）も要求する。コード未入力は 401 `otp_required`。 */
  secondFactor?: SecondFactor;
};

const publicUser = (u: User) => ({ id: u.id, email: u.email, role: u.role });
const normalizeEmail = (e: string) => e.normalize('NFKC').trim().toLowerCase();

export function createAuth(o: AuthOptions) {
  const ttl = o.accessTtlSec ?? 900;
  const now = o.now ?? Date.now;
  const maxFailures = o.maxFailures ?? 5;
  const lockMs = o.lockMs ?? 15 * 60_000;
  const failures = new Map<string, { count: number; until: number }>();
  let dummyHash: Promise<string> | null = null; // ユーザーが存在しない場合も同程度の時間をかけ、存在有無を推測されにくくする

  const authenticate = (optional = false): Middleware => async (c, next) => {
    const m = /^Bearer ([\w.-]+)$/.exec(c.req.headers.get('authorization') ?? '');
    let user: User | null = null;
    if (m) {
      try {
        const claims = await verifyJwt(m[1]!, o.jwtSecret, { issuer: o.issuer, requireExp: true, now: now() });
        user = claims.sub ? await o.users.findById(claims.sub) : null; // 削除・権限変更を即時に反映するため毎回取得する
      } catch {
        user = null;
      }
    }
    if (!user && !optional) return json({ error: { code: 'unauthorized', message: '認証が必要です' } }, { status: 401, headers: { 'www-authenticate': 'Bearer' } });
    if (user) c.state.user = publicUser(user);
    return next();
  };
  const requireRole = (...roles: Role[]): Middleware => async (c, next) => {
    const user = c.state.user as { role: Role } | undefined;
    if (!user) return json({ error: { code: 'unauthorized', message: '認証が必要です' } }, { status: 401 });
    if (!roles.includes(user.role)) return json({ error: { code: 'forbidden', message: '権限がありません' } }, { status: 403 });
    return next();
  };

  const credentials = v.object({ email: v.string({ email: true, max: 254 }), password: v.string({ min: 10, max: 128, trim: false }) });
  const loginBody = v.object({ email: v.string({ max: 254 }), password: v.string({ max: 128, trim: false }), otp: v.string({ max: 12 }).optional() });

  function register(app: App, base = '/auth') {
    if (o.allowRegistration ?? true) {
      app.post(`${base}/register`, async (c) => {
        const body = parseOrThrow(credentials, await readJson(c.req));
        const created = await o.users.create({ email: normalizeEmail(body.email), passwordHash: await hashPassword(body.password), role: o.defaultRole ?? 'member' });
        if (created === 'email_taken') throw new HttpError(409, 'このメールアドレスは登録できません', 'email_taken');
        return json({ user: publicUser(created) }, { status: 201 });
      });
    }

    app.post(`${base}/login`, async (c) => {
      const body = parseOrThrow(loginBody, await readJson(c.req));
      const email = normalizeEmail(body.email);
      const f = failures.get(email);
      if (f && f.until > now() && f.count >= maxFailures) throw new HttpError(429, 'ログインの試行回数が上限に達しました。しばらくしてからお試しください', 'locked');
      const user = await o.users.findByEmail(email);
      dummyHash ??= hashPassword('dummy-password-for-timing');
      const ok = await verifyPassword(body.password, user ? user.passwordHash : await dummyHash);
      if (!user || !ok) {
        const cur = f && f.until > now() ? f : { count: 0, until: now() + lockMs };
        failures.set(email, { count: cur.count + 1, until: cur.until });
        if (failures.size > 10_000) failures.delete(failures.keys().next().value as string);
        throw new HttpError(401, 'メールアドレスまたはパスワードが正しくありません', 'invalid_credentials');
      }
      if (o.secondFactor && (await o.secondFactor.required(user))) {
        if (!body.otp) throw new HttpError(401, '確認コードを入力してください', 'otp_required');
        if (!(await o.secondFactor.verify(user, body.otp))) {
          const cur = f && f.until > now() ? f : { count: 0, until: now() + lockMs };
          failures.set(email, { count: cur.count + 1, until: cur.until });
          throw new HttpError(401, 'メールアドレス、パスワードまたは確認コードが正しくありません', 'invalid_credentials');
        }
      }
      failures.delete(email);
      const accessToken = await signJwt({ sub: user.id, role: user.role, iss: o.issuer }, o.jwtSecret, { expiresInSec: ttl, now: now() });
      return json({ accessToken, tokenType: 'Bearer', expiresIn: ttl, user: publicUser(user) });
    });

    app.get(`${base}/me`, (c: Ctx) => json({ user: c.state.user }));
  }
  return { register, authenticate, requireRole };
}

/** テスト・プロトタイプ用のメモリ実装。 */
export function createMemoryUserStore(): UserStore {
  const byId = new Map<string, User>();
  return {
    async findByEmail(email) {
      return [...byId.values()].find((u) => u.email === email) ?? null;
    },
    async findById(id) {
      return byId.get(id) ?? null;
    },
    async create(u) {
      if ([...byId.values()].some((x) => x.email === u.email)) return 'email_taken';
      const user = { ...u, id: crypto.randomUUID() };
      byId.set(user.id, user);
      return user;
    },
  };
}
