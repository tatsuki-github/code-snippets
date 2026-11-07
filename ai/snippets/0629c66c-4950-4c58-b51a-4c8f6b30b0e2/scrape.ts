/** 行儀のよいスクレイピングの土台: robots.txt の解釈、ホスト単位のレート制御つき取得（サイズ上限・タイムアウト・再試行）、HTML からのテキスト/リンク抽出。複雑な DOM は cheerio や Playwright を使うこと。 */
export type RobotsRules = { allow: string[]; disallow: string[]; crawlDelaySec?: number };

/** User-agent に最も具体的に一致するグループの規則を返す（無ければ * 、それも無ければ全許可）。 */
export function parseRobots(text: string, userAgent: string): RobotsRules {
  const groups: { agents: string[]; rules: RobotsRules }[] = [];
  let cur: { agents: string[]; rules: RobotsRules } | null = null;
  let lastWasAgent = false;
  for (const raw of text.split(/\r?\n/)) {
    const line = raw.replace(/#.*/, '').trim();
    const i = line.indexOf(':');
    if (i < 0) continue;
    const key = line.slice(0, i).trim().toLowerCase();
    const val = line.slice(i + 1).trim();
    if (key === 'user-agent') {
      if (!cur || !lastWasAgent) groups.push((cur = { agents: [], rules: { allow: [], disallow: [] } }));
      cur.agents.push(val.toLowerCase());
      lastWasAgent = true;
      continue;
    }
    lastWasAgent = false;
    if (!cur) continue;
    if (key === 'allow' && val) cur.rules.allow.push(val);
    else if (key === 'disallow' && val) cur.rules.disallow.push(val);
    else if (key === 'crawl-delay' && Number.isFinite(Number(val))) cur.rules.crawlDelaySec = Number(val);
  }
  const ua = userAgent.toLowerCase();
  const specific = groups.filter((g) => g.agents.some((a) => a !== '*' && a !== '' && ua.includes(a)));
  const pick = specific.length ? specific : groups.filter((g) => g.agents.includes('*'));
  return pick.reduce<RobotsRules>((acc, g) => ({ allow: [...acc.allow, ...g.rules.allow], disallow: [...acc.disallow, ...g.rules.disallow], crawlDelaySec: g.rules.crawlDelaySec ?? acc.crawlDelaySec }), { allow: [], disallow: [] });
}

/** robots.txt のパターン照合（* は任意の文字列、末尾の $ は終端）。正規表現を使わず、悪意あるパターンでも指数時間にならない。 */
function matchesPattern(pattern: string, text: string): boolean {
  const anchored = pattern.endsWith('$');
  const p = anchored ? pattern.slice(0, -1) : pattern;
  let pi = 0, ti = 0, star = -1, mark = 0;
  while (ti < text.length) {
    if (pi === p.length) {
      if (!anchored) return true; // パターンを使い切った（前方一致）
      if (star < 0) return false;
      (pi = star + 1), (ti = ++mark); // $ で終端を要求される場合は * の割り当てを増やして再試行
    } else if (p[pi] === '*') (star = pi++), (mark = ti);
    else if (p[pi] === text[ti]) (pi++, ti++);
    else if (star >= 0) (pi = star + 1), (ti = ++mark);
    else return false;
  }
  while (pi < p.length && p[pi] === '*') pi++;
  return pi === p.length;
}
/** 最も長く一致する規則が優先され、同長なら Allow を優先する（RFC 9309）。 */
export function isAllowedByRobots(rules: RobotsRules, pathAndQuery: string): boolean {
  let best = { len: -1, allow: true };
  for (const [list, allow] of [[rules.disallow, false], [rules.allow, true]] as const) {
    for (const p of list) {
      if (p.length <= 512 && matchesPattern(p, pathAndQuery.slice(0, 2048)) && (p.length > best.len || (p.length === best.len && allow))) best = { len: p.length, allow };
    }
  }
  return best.allow;
}

/** IPv4 リテラルが公開アドレスか（ループバック・プライベート・リンクローカル(クラウドのメタデータ 169.254.169.254)・CGNAT・予約済み・マルチキャストを除く）。 */
function isPublicIPv4(host: string): boolean {
  const m = /^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/.exec(host);
  if (!m) return false;
  const [a, b, c] = [Number(m[1]), Number(m[2]), Number(m[3])];
  if ([a, b, c, Number(m[4])].some((n) => n > 255)) return false;
  return !(a === 0 || a === 10 || a === 127 || a >= 224 || (a === 100 && b >= 64 && b <= 127) || (a === 169 && b === 254) || (a === 172 && b >= 16 && b <= 31) || (a === 192 && b === 168) || (a === 192 && b === 0 && c === 0) || (a === 198 && (b === 18 || b === 19)));
}
/**
 * 取得してよい URL か（SSRF 対策）。http/https のみ、ユーザー情報なし、IP リテラルは公開アドレスのみ、localhost・単一ラベル・内部向けの名前（.local / .internal など）は拒否。
 * URL クラスが 0x7f.1 や 2130706433 のような表記を 127.0.0.1 に正規化した後で判定する。
 * DNS の解決結果（公開名が内部 IP を指す場合）は見ない。ユーザー入力の URL を扱うときは、接続先 IP を検査できる fetch 実装（fetchImpl）も併用すること。
 */
export function isPublicHttpUrl(raw: string): boolean {
  let u: URL;
  try {
    u = new URL(raw);
  } catch {
    return false;
  }
  if ((u.protocol !== 'http:' && u.protocol !== 'https:') || u.username || u.password) return false;
  const host = u.hostname.toLowerCase().replace(/^\[|\]$/g, '').replace(/\.$/, '');
  if (host.includes(':')) {
    // IPv6: グローバルユニキャスト 2000::/3 のみ許可（::1・fe80::・fc00::・::ffff:（IPv4 射影）は拒否）。ドキュメント用・6to4・Teredo も除く
    const [first = '', second = ''] = host.split(':');
    const n = parseInt(first, 16);
    return Number.isFinite(n) && n >= 0x2000 && n <= 0x3fff && n !== 0x2002 && !(n === 0x2001 && (second === '' || second === '0' || second === '0000' || second === 'db8'));
  }
  if (/^[\d.]+$/.test(host)) return isPublicIPv4(host);
  if (host === 'localhost' || !host.includes('.')) return false;
  return !/\.(localhost|local|internal|lan|home|corp|intranet|home\.arpa)$/.test(host);
}

type Res = { ok: boolean; status: number; headers: { get(n: string): string | null }; text(): Promise<string> };
type Fetch = (url: string, init: { headers: Record<string, string>; signal: AbortSignal; redirect: 'follow' | 'manual' }) => Promise<Res>;
export function createPoliteFetcher(o: { userAgent: string; minIntervalMs?: number; timeoutMs?: number; maxBytes?: number; retries?: number; maxRedirects?: number; /** 取得してよい URL か。既定は isPublicHttpUrl（内部ネットワークへの SSRF を防ぐ）。社内サイトを巡回する場合だけ上書きする */ allowUrl?: (url: string) => boolean; fetchImpl?: Fetch; sleep?: (ms: number) => Promise<void>; now?: () => number }) {
  const interval = o.minIntervalMs ?? 1000;
  const f = o.fetchImpl ?? (fetch as unknown as Fetch);
  const sleep = o.sleep ?? ((ms: number) => new Promise<void>((r) => setTimeout(r, ms)));
  const now = o.now ?? Date.now;
  const nextAt = new Map<string, number>();
  const chain = new Map<string, Promise<unknown>>();
  const allow = o.allowUrl ?? isPublicHttpUrl;
  const fetchOnce = async (start: string): Promise<string> => {
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), o.timeoutMs ?? 15_000);
    try {
      // リダイレクトは自分で辿り、移動先もそのつど検査する（公開サイト → 169.254.169.254 のような転送で内部へ到達させない）
      let url = start;
      let res: Res;
      for (let hop = 0; ; hop++) {
        if (!allow(url)) throw new Error(`blocked URL: ${url}`);
        res = await f(url, { headers: { 'User-Agent': o.userAgent, Accept: 'text/html,*/*' }, signal: ctrl.signal, redirect: 'manual' });
        const location = res.status >= 300 && res.status < 400 ? res.headers.get('location') : null;
        if (!location) break;
        if (hop >= (o.maxRedirects ?? 5)) throw new Error('too many redirects');
        url = new URL(location, url).toString();
      }
      if (res.status === 429 || res.status >= 500) throw Object.assign(new Error(`HTTP ${res.status}`), { retryable: true });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const len = Number(res.headers.get('content-length') ?? 0);
      if (len > (o.maxBytes ?? 5_000_000)) throw new Error('response too large');
      const text = await res.text();
      if (text.length > (o.maxBytes ?? 5_000_000)) throw new Error('response too large');
      return text;
    } finally {
      clearTimeout(timer);
    }
  };
  return {
    /** 同じホストへのリクエストを直列化し、minIntervalMs 以上の間隔を空ける。5xx/429 は指数バックオフで再試行。 */
    get(url: string): Promise<string> {
      const host = new URL(url).host;
      const run = async () => {
        const wait = (nextAt.get(host) ?? 0) - now();
        if (wait > 0) await sleep(wait);
        try {
          for (let attempt = 0; ; attempt++) {
            try {
              return await fetchOnce(url);
            } catch (e) {
              if (!(e as { retryable?: boolean }).retryable || attempt >= (o.retries ?? 2)) throw e;
              await sleep(1000 * 2 ** attempt);
            }
          }
        } finally {
          nextAt.set(host, now() + interval);
        }
      };
      const p = (chain.get(host) ?? Promise.resolve()).then(run, run);
      chain.set(host, p.catch(() => undefined));
      return p;
    },
  };
}

const codePoint = (cp: number, fallback: string) => (Number.isInteger(cp) && cp >= 0 && cp <= 0x10ffff ? String.fromCodePoint(cp) : fallback); // 範囲外の &#x110000; で例外にしない
const ENTITIES: Record<string, string> = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ' };
const decodeEntities = (s: string) => s.replace(/&(#x[0-9a-f]+|#\d+|[a-z]+);/gi, (m, e: string) => (e[0] === '#' ? codePoint(e[1] === 'x' || e[1] === 'X' ? parseInt(e.slice(2), 16) : Number(e.slice(1)), m) : Object.hasOwn(ENTITIES, e.toLowerCase()) ? ENTITIES[e.toLowerCase()]! : m));
const BLOCK_TAGS = new Set(['p', 'div', 'li', 'tr', 'br', 'h1', 'h2', 'h3', 'h4', 'h5', 'h6', 'section', 'article', 'ul', 'ol', 'table']);
const SKIP_TAGS = new Set(['script', 'style', 'noscript', 'template']);
/** script/style/コメントを除いて可視テキストを取り出す（簡易版）。1 回の走査で完了し、壊れた HTML でも入力長に比例する時間で終わる。 */
export function htmlToText(html: string): string {
  const lower = html.toLowerCase();
  let out = '';
  let i = 0;
  while (i < html.length) {
    const lt = html.indexOf('<', i);
    if (lt < 0) {
      out += html.slice(i);
      break;
    }
    out += html.slice(i, lt);
    if (html.startsWith('<!--', lt)) {
      const end = html.indexOf('-->', lt + 4);
      i = end < 0 ? html.length : end + 3; // 閉じていないコメントは末尾まで（ブラウザと同じ）
      out += ' ';
      continue;
    }
    const m = /^<(\/?)([a-z][a-z0-9]*)/.exec(lower.slice(lt, lt + 40));
    if (!m) {
      out += '<'; // タグではない '<'（例: 1 < 2）
      i = lt + 1;
      continue;
    }
    const gt = html.indexOf('>', lt);
    if (gt < 0) {
      i = html.length; // 閉じていないタグは捨てる
      break;
    }
    const name = m[2]!;
    if (!m[1] && SKIP_TAGS.has(name)) {
      const close = lower.indexOf(`</${name}`, gt + 1);
      const closeEnd = close < 0 ? -1 : html.indexOf('>', close);
      i = closeEnd < 0 ? html.length : closeEnd + 1;
      out += ' ';
      continue;
    }
    out += BLOCK_TAGS.has(name) && (m[1] || name === 'br') ? '\n' : ' ';
    i = gt + 1;
  }
  return decodeEntities(out).replace(/[ \t\f\v\u00a0]+/g, ' ').replace(/ *\n */g, '\n').replace(/\n{3,}/g, '\n\n').trim();
}
/** a[href] を絶対 URL にして重複除去（http/https のみ、フラグメント除去）。sameOrigin で同一オリジンに限定。 */
export function extractLinks(html: string, baseUrl: string, o: { sameOrigin?: boolean } = {}): string[] {
  const base = new URL(baseUrl);
  const out = new Set<string>();
  const lower = html.toLowerCase();
  for (let i = lower.indexOf('<a'); i >= 0; i = lower.indexOf('<a', i + 2)) {
    if (!/[\s>]/.test(lower[i + 2] ?? '')) continue; // <abbr> など別のタグ
    const end = html.indexOf('>', i);
    if (end < 0) break;
    const m = /\shref\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]+))/i.exec(html.slice(i, end));
    if (!m) continue;
    const href = decodeEntities((m[1] ?? m[2] ?? m[3] ?? '').trim());
    try {
      const u = new URL(href, base);
      if (u.protocol !== 'http:' && u.protocol !== 'https:') continue;
      if (o.sameOrigin && u.origin !== base.origin) continue;
      u.hash = '';
      out.add(u.toString());
    } catch {
      /* 不正な URL は無視 */
    }
  }
  return [...out];
}
