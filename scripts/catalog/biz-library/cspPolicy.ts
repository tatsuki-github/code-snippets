// Content-Security-Policy の組み立て・点検と、違反レポートの受け取り。
// - リクエストごとの nonce と 'strict-dynamic' を使う「strict CSP」を既定にする（許可するドメインを並べる方式より破られにくい）
// - 'unsafe-inline' / 'unsafe-eval' / * / http: / data: のスクリプトなど、弱い指定を点検して理由つきで返す
// - まず Content-Security-Policy-Report-Only で出し、違反レポートを集めてから強制に切り替える
// - 違反レポートは旧形式（report-uri / application/csp-report）と Reporting API（report-to / application/reports+json）の両方を読む

export type Directives = Record<string, string[] | true>;

/** 暗号学的な乱数の nonce（base64。1 リクエストで 1 つ・使い回さない） */
export function createNonce(bytes = 16) {
  const b = crypto.getRandomValues(new Uint8Array(bytes));
  return btoa(String.fromCharCode(...b));
}

export type StrictCspOptions = {
  nonce: string;
  /** レポートの送り先（report-uri）と Reporting API のグループ名（report-to） */
  reportUri?: string;
  reportTo?: string;
  /** 追加・上書きしたいディレクティブ */
  extra?: Directives;
  /** Trusted Types を求める（DOM XSS 対策。対応ブラウザのみ） */
  trustedTypes?: boolean;
  /** 'strict-dynamic' に対応しない古いブラウザ向けに https: と 'unsafe-inline' を後ろに足す（新しいブラウザでは無視される） */
  legacyFallback?: boolean;
};

export function strictCsp(o: StrictCspOptions): Directives {
  if (!/^[A-Za-z0-9+/_-]{16,}={0,2}$/.test(o.nonce)) throw new Error('nonce は 16 文字以上の base64');
  const d: Directives = {
    'default-src': ["'self'"],
    'script-src': [`'nonce-${o.nonce}'`, "'strict-dynamic'", ...(o.legacyFallback ? ['https:', "'unsafe-inline'"] : [])],
    'style-src': ["'self'", `'nonce-${o.nonce}'`],
    'img-src': ["'self'", 'data:', 'https:'],
    'font-src': ["'self'"],
    'connect-src': ["'self'"],
    'object-src': ["'none'"],
    'base-uri': ["'none'"],
    'frame-ancestors': ["'none'"],
    'form-action': ["'self'"],
    'upgrade-insecure-requests': true,
  };
  if (o.trustedTypes) d['require-trusted-types-for'] = ["'script'"];
  if (o.reportUri) d['report-uri'] = [o.reportUri];
  if (o.reportTo) d['report-to'] = [o.reportTo];
  return { ...d, ...(o.extra ?? {}) };
}

const TOKEN = /^[A-Za-z0-9!#$%&'*+\-./:=?@_~;[\]]+$/;

export function serializeCsp(d: Directives) {
  return Object.entries(d)
    .map(([name, v]) => {
      if (!/^[a-z-]+$/.test(name)) throw new Error(`ディレクティブ名が不正: ${name}`);
      if (v === true) return name;
      for (const s of v) if (!TOKEN.test(s) || s.includes(';') || s.includes(',')) throw new Error(`${name} の値が不正（空白・; ・, を含められない）: ${s}`);
      return `${name} ${v.join(' ')}`;
    })
    .join('; ');
}

export function parseCsp(header: string): Directives {
  const d: Directives = {};
  for (const part of header.split(';')) {
    const [name, ...vals] = part.trim().split(/\s+/);
    if (!name) continue;
    const n = name.toLowerCase();
    if (n in d) continue; // 同じディレクティブの 2 回目以降はブラウザも無視する
    d[n] = vals.length ? vals : true;
  }
  return d;
}

export type Finding = { level: 'high' | 'medium' | 'low'; directive: string; message: string };

/** 弱い指定を点検する（CSP Evaluator の主な項目） */
export function auditCsp(input: string | Directives): Finding[] {
  const d = typeof input === 'string' ? parseCsp(input) : input;
  const out: Finding[] = [];
  const list = (k: string) => (Array.isArray(d[k]) ? (d[k] as string[]).map((x) => x.toLowerCase()) : null);
  const script = list('script-src') ?? list('default-src');
  const scriptName = d['script-src'] ? 'script-src' : 'default-src';
  if (!script) out.push({ level: 'high', directive: 'script-src', message: 'script-src も default-src も無い（スクリプトの制限が無い）' });
  else {
    const strictDynamic = script.includes("'strict-dynamic'");
    const hasNonceOrHash = script.some((s) => /^'(nonce|sha256|sha384|sha512)-/.test(s));
    if (script.includes("'unsafe-inline'") && !hasNonceOrHash)
      out.push({ level: 'high', directive: scriptName, message: "'unsafe-inline' があり nonce / hash が無い（インラインのスクリプト注入を防げない）" });
    if (script.includes("'unsafe-eval'")) out.push({ level: 'medium', directive: scriptName, message: "'unsafe-eval' がある（eval / new Function を許す）" });
    if (!strictDynamic) {
      for (const s of script) {
        if (s === '*' || s === 'https:' || s === 'http:' || s === 'data:' || s === 'blob:')
          out.push({ level: 'high', directive: scriptName, message: `${s} を許している（どこからでもスクリプトを読める）` });
        else if (/^(https?:\/\/)?\*\./.test(s))
          out.push({ level: 'medium', directive: scriptName, message: `ワイルドカードのドメイン ${s}（配下に JSONP や任意のファイルを置けると突破される）` });
        else if (/(googleapis\.com|gstatic\.com|cdnjs\.cloudflare\.com|cdn\.jsdelivr\.net|unpkg\.com)/.test(s))
          out.push({
            level: 'medium',
            directive: scriptName,
            message: `${s} は誰でもファイルを置ける・JSONP があるため、許可リスト方式では突破されやすい（nonce と 'strict-dynamic' を推奨）`,
          });
      }
      if (!hasNonceOrHash) out.push({ level: 'low', directive: scriptName, message: "nonce / hash と 'strict-dynamic' を使っていない（許可リスト方式）" });
    }
  }
  const obj = list('object-src') ?? list('default-src');
  if (!obj || !(obj.length === 1 && obj[0] === "'none'")) out.push({ level: 'high', directive: 'object-src', message: "object-src 'none' が無い（プラグインからの実行を許す）" });
  const base = list('base-uri');
  if (!base || !(base.includes("'none'") || base.includes("'self'")))
    out.push({ level: 'medium', directive: 'base-uri', message: 'base-uri が無い（<base> の注入で nonce つきの相対スクリプトを差し替えられる）' });
  if (!d['frame-ancestors']) out.push({ level: 'low', directive: 'frame-ancestors', message: 'frame-ancestors が無い（クリックジャッキング。X-Frame-Options でも可）' });
  for (const [k, v] of Object.entries(d))
    if (Array.isArray(v) && v.some((s) => /^'nonce-/.test(s) && s.length < 'nonce-'.length + 2 + 16))
      out.push({ level: 'medium', directive: k, message: 'nonce が短い（16 文字以上の乱数にする）' });
  if (!d['report-uri'] && !d['report-to']) out.push({ level: 'low', directive: 'report-uri', message: '違反レポートの送り先が無い（突破や誤検知に気づけない）' });
  return out;
}

export type Violation = {
  documentUri: string;
  blockedUri: string;
  directive: string;
  sourceFile?: string;
  line?: number;
  sample?: string;
  disposition: 'enforce' | 'report';
  userAgent?: string;
};

/** 違反レポートの本文を読む（旧形式・Reporting API の配列のどちらでも） */
export function parseViolationReports(body: unknown, userAgent?: string): Violation[] {
  const items: unknown[] = Array.isArray(body) ? body : [body];
  const out: Violation[] = [];
  for (const it of items) {
    if (!it || typeof it !== 'object') continue;
    const o = it as Record<string, unknown>;
    const r = (o['csp-report'] ?? (o.type === 'csp-violation' ? o.body : null)) as Record<string, unknown> | null;
    if (!r || typeof r !== 'object') continue;
    const g = (a: string, b: string) => (r[a] ?? r[b]) as string | number | undefined;
    const directive = String(g('effective-directive', 'effectiveDirective') ?? g('violated-directive', 'violatedDirective') ?? '').split(' ')[0]!;
    out.push({
      documentUri: String(g('document-uri', 'documentURL') ?? ''),
      blockedUri: String(g('blocked-uri', 'blockedURL') ?? ''),
      directive,
      sourceFile: g('source-file', 'sourceFile') as string | undefined,
      line: Number(g('line-number', 'lineNumber')) || undefined,
      sample: (g('script-sample', 'sample') as string | undefined)?.slice(0, 40),
      disposition: String(g('disposition', 'disposition') ?? 'enforce') === 'report' ? 'report' : 'enforce',
      userAgent: (o.user_agent as string | undefined) ?? userAgent,
    });
  }
  return out;
}

/** ブラウザ拡張・翻訳ツールなど、サイトと関係なく出る違反（集計から外す） */
export function isNoise(v: Violation) {
  return (
    /^(chrome|moz|safari(-web)?|ms-browser)-extension:/.test(v.blockedUri) ||
    /^(chrome|moz|safari(-web)?)-extension:/.test(v.sourceFile ?? '') ||
    v.blockedUri === 'about' ||
    /^(webkit-masked-url|translate\.googleapis\.com)/.test(v.blockedUri)
  );
}

/** 違反を「ディレクティブ × 読み込み先の origin」でまとめる（多い順） */
export function summarizeViolations(vs: Violation[]) {
  const m = new Map<string, { directive: string; blocked: string; count: number; pages: Set<string>; sample?: string }>();
  for (const v of vs) {
    if (isNoise(v)) continue;
    let blocked = v.blockedUri;
    try {
      if (/^https?:/.test(blocked)) blocked = new URL(blocked).origin;
    } catch {
      /* そのまま */
    }
    const key = `${v.directive}|${blocked}`;
    const e = m.get(key) ?? { directive: v.directive, blocked, count: 0, pages: new Set<string>(), sample: v.sample };
    e.count++;
    try {
      e.pages.add(new URL(v.documentUri).pathname);
    } catch {
      e.pages.add(v.documentUri);
    }
    m.set(key, e);
  }
  return [...m.values()].sort((a, b) => b.count - a.count).map((e) => ({ ...e, pages: [...e.pages].slice(0, 5) }));
}
