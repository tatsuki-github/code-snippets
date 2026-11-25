// 漏洩したパスワードの照合（Have I Been Pwned の Pwned Passwords・k-匿名性）。NIST SP 800-63B が求める「既知の漏洩パスワードの拒否」。
// - パスワードの SHA-1 の先頭 5 文字だけを送り、返ってきた数百件の候補と手元で照合する（パスワードもハッシュ全体も外へ出ない）
// - Add-Padding で応答の件数をそろえ、通信の大きさから推測されにくくする
// - API が落ちているときに登録・変更を止めるか通すかは呼び出し側が決める（failOpen）
// - 利用者の情報（メールアドレス・名前・サービス名）を含むパスワードも拒否できる

export class PwnedCheckError extends Error {}

async function sha1Hex(s: string) {
  const d = new Uint8Array(await crypto.subtle.digest('SHA-1', new TextEncoder().encode(s)));
  return Array.from(d, (b) => b.toString(16).padStart(2, '0'))
    .join('')
    .toUpperCase();
}

export type PwnedOptions = {
  fetch?: typeof fetch;
  timeoutMs?: number;
  /** API に届かないとき: true なら「漏洩なし」として通す、false なら例外 */
  failOpen?: boolean;
  /** 先頭 5 文字ごとの応答の保持（同じ接頭辞の照会を減らす。Map など） */
  cache?: Map<string, string>;
  endpoint?: string;
  userAgent?: string;
};

export type PwnedResult = { pwned: boolean; count: number; checked: boolean };

export async function checkPwnedPassword(password: string, opts: PwnedOptions = {}): Promise<PwnedResult> {
  if (!password) return { pwned: false, count: 0, checked: false };
  const hash = await sha1Hex(password);
  const prefix = hash.slice(0, 5),
    suffix = hash.slice(5);
  let body = opts.cache?.get(prefix);
  if (body === undefined) {
    const ac = new AbortController();
    const timer = setTimeout(() => ac.abort(), opts.timeoutMs ?? 3000);
    try {
      const res = await (opts.fetch ?? fetch)(`${opts.endpoint ?? 'https://api.pwnedpasswords.com/range/'}${prefix}`, {
        headers: { 'Add-Padding': 'true', 'User-Agent': opts.userAgent ?? 'password-check' },
        signal: ac.signal,
      });
      if (!res.ok) throw new PwnedCheckError(`Pwned Passwords API: HTTP ${res.status}`);
      body = await res.text();
      opts.cache?.set(prefix, body);
    } catch (e) {
      if (opts.failOpen) return { pwned: false, count: 0, checked: false };
      throw e instanceof PwnedCheckError ? e : new PwnedCheckError(`Pwned Passwords API に届かない: ${(e as Error).message}`);
    } finally {
      clearTimeout(timer);
    }
  }
  for (const line of body.split(/\r?\n/)) {
    const [s, c] = line.trim().split(':');
    if (s?.toUpperCase() === suffix) {
      const count = Number(c);
      // パディングの行は件数 0
      return { pwned: count > 0, count: count > 0 ? count : 0, checked: true };
    }
  }
  return { pwned: false, count: 0, checked: true };
}

/** よく使われるパスワード（HIBP に届かないときの最低限の手元の照合。必要に応じて増やす） */
export const COMMON = new Set(
  'password password1 password123 passw0rd 123456 1234567 12345678 123456789 1234567890 qwerty qwerty123 qwertyuiop 111111 000000 abc123 iloveyou admin admin123 welcome welcome1 letmein monkey dragon sunshine princess football baseball master shadow superman 1q2w3e4r 1qaz2wsx zaq12wsx asdfghjk asdfasdf p@ssw0rd p@ssword changeme secret test1234 aaaaaaaa abcd1234'.split(
    ' ',
  ),
);

const norm = (s: string) => s.normalize('NFKC').toLowerCase();
/** 1337 文字（p@ssw0rd → password）を戻す */
const unleet = (s: string) => s.replace(/[@4]/g, 'a').replace(/3/g, 'e').replace(/[1!|]/g, 'i').replace(/0/g, 'o').replace(/[$5]/g, 's').replace(/7/g, 't');

export type ContextIssue = 'common' | 'contains_user_info' | 'repetitive' | 'sequential' | 'too_short';

/**
 * 漏洩の照合の前に、手元で分かる弱さを調べる。
 * userInputs にはメールアドレス・ユーザー名・氏名・サービス名などを渡す（3 文字以上の部分を含むと拒否）。
 */
export function contextIssues(password: string, userInputs: string[] = [], minLength = 8): ContextIssue[] {
  const p = norm(password);
  const out: ContextIssue[] = [];
  if ([...password].length < minLength) out.push('too_short');
  const stripped = p.replace(/[\d!@#$%^&*._-]+$/, '');
  if (COMMON.has(p) || COMMON.has(unleet(p)) || (stripped.length >= 4 && (COMMON.has(stripped) || COMMON.has(unleet(stripped))))) out.push('common');
  const parts = userInputs.flatMap((u) => norm(u).split(/[@.\s_+-]+/)).filter((x) => x.length >= 3);
  if (parts.some((x) => p.includes(x) || unleet(p).includes(x))) out.push('contains_user_info');
  if (/^(.+?)\1+$/.test(p) || new Set(p).size <= 2) out.push('repetitive');
  const codes = [...p].map((c) => c.codePointAt(0)!);
  let run = 1,
    best = 1;
  for (let i = 1; i < codes.length; i++) {
    run = Math.abs(codes[i]! - codes[i - 1]!) === 1 && (i < 2 || codes[i]! - codes[i - 1]! === codes[i - 1]! - codes[i - 2]!) ? run + 1 : 1;
    best = Math.max(best, run);
  }
  if (codes.length >= 4 && best >= Math.max(4, Math.ceil(codes.length * 0.6))) out.push('sequential');
  return out;
}

const MESSAGES: Record<ContextIssue | 'pwned', string> = {
  too_short: '短すぎます',
  common: 'よく使われるパスワードです',
  contains_user_info: 'メールアドレスや名前を含めないでください',
  repetitive: '同じ文字や並びの繰り返しです',
  sequential: '連続した文字（abcd・1234 など）です',
  pwned: '過去に漏洩したパスワードです。別のものにしてください',
};

/** 登録・変更時の判定をまとめて行う */
export async function assessPassword(password: string, opts: PwnedOptions & { userInputs?: string[]; minLength?: number } = {}) {
  const issues: (ContextIssue | 'pwned')[] = contextIssues(password, opts.userInputs, opts.minLength);
  let breach: PwnedResult = { pwned: false, count: 0, checked: false };
  if (!issues.includes('too_short')) {
    breach = await checkPwnedPassword(password, opts);
    if (breach.pwned) issues.push('pwned');
  }
  return { ok: issues.length === 0, issues, messages: issues.map((i) => MESSAGES[i]), breach };
}
