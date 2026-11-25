// 文字列に紛れ込んだ秘密情報（API キー・トークン・秘密鍵・接続文字列のパスワード）を見つけて伏せる。
// 使いどころ: ログの出力前・エラー報告の送信前・利用者が貼った設定の保存前・LLM へ渡す前・CI での差分の検査。
// - 形の決まったキー（AWS・GitHub・Slack・Stripe・Google・OpenAI / Anthropic・SendGrid・JWT・秘密鍵）は正規表現で
// - password= / secret: / token= の後ろの値は、ありふれた値（changeme・xxx・${VAR}）を除いてエントロピーで判定
// - 見つけた値そのものは返さず、先頭 4 文字と SHA-256 の指紋だけを返す（検出結果からの二次漏洩を防ぐ）

export type Rule = { id: string; title: string; pattern: RegExp; group?: number; minEntropy?: number };

export const RULES: Rule[] = [
  {
    id: 'private-key',
    title: '秘密鍵',
    pattern:
      /-----BEGIN (?:RSA |EC |DSA |OPENSSH |ENCRYPTED |PGP )?PRIVATE KEY(?: BLOCK)?-----[\s\S]*?-----END (?:RSA |EC |DSA |OPENSSH |ENCRYPTED |PGP )?PRIVATE KEY(?: BLOCK)?-----/g,
  },
  { id: 'aws-access-key', title: 'AWS アクセスキー ID', pattern: /\b((?:AKIA|ASIA|ABIA|ACCA)[A-Z0-9]{16})\b/g, group: 1 },
  { id: 'aws-secret-key', title: 'AWS シークレットアクセスキー', pattern: /aws_?secret_?access_?key["']?\s*[:=]\s*["']?([A-Za-z0-9/+=]{40})\b/gi, group: 1 },
  { id: 'github-token', title: 'GitHub トークン', pattern: /\b((?:ghp|gho|ghu|ghs|ghr)_[A-Za-z0-9]{36,255}|github_pat_[A-Za-z0-9_]{22,255})\b/g, group: 1 },
  { id: 'gitlab-token', title: 'GitLab トークン', pattern: /\b(glpat-[A-Za-z0-9_-]{20,})\b/g, group: 1 },
  { id: 'slack-token', title: 'Slack トークン', pattern: /\b(xox[abprs]-[A-Za-z0-9-]{10,})\b/g, group: 1 },
  { id: 'slack-webhook', title: 'Slack Incoming Webhook', pattern: /(https:\/\/hooks\.slack\.com\/services\/T[A-Z0-9]+\/B[A-Z0-9]+\/[A-Za-z0-9]{20,})/g, group: 1 },
  { id: 'stripe-key', title: 'Stripe の秘密キー', pattern: /\b((?:sk|rk)_(?:live|test)_[A-Za-z0-9]{20,})\b/g, group: 1 },
  { id: 'google-api-key', title: 'Google API キー', pattern: /\b(AIza[0-9A-Za-z_-]{35})\b/g, group: 1 },
  { id: 'anthropic-key', title: 'Anthropic API キー', pattern: /\b(sk-ant-(?:api|admin)\d{2}-[A-Za-z0-9_-]{80,})\b/g, group: 1 },
  { id: 'openai-key', title: 'OpenAI API キー', pattern: /\b(sk-(?:proj-|svcacct-)?[A-Za-z0-9_-]{20,}T3BlbkFJ[A-Za-z0-9_-]{20,})\b/g, group: 1 },
  { id: 'sendgrid-key', title: 'SendGrid API キー', pattern: /\b(SG\.[A-Za-z0-9_-]{22}\.[A-Za-z0-9_-]{43})\b/g, group: 1 },
  { id: 'npm-token', title: 'npm トークン', pattern: /\b(npm_[A-Za-z0-9]{36})\b/g, group: 1 },
  { id: 'jwt', title: 'JWT', pattern: /\b(eyJ[A-Za-z0-9_-]{10,}\.eyJ[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,})\b/g, group: 1 },
  { id: 'url-password', title: '接続文字列のパスワード', pattern: /\b[a-z][a-z0-9+.-]*:\/\/[^\s:/@]+:([^\s@/]{3,})@[^\s/]+/gi, group: 1 },
  { id: 'bearer', title: 'Authorization ヘッダーのトークン', pattern: /\bauthorization["']?\s*[:=]\s*["']?(?:Bearer|Basic|token)\s+([A-Za-z0-9._~+/=-]{16,})/gi, group: 1 },
  {
    id: 'generic-secret',
    title: '秘密らしい設定値',
    pattern: /\b(?:[A-Za-z0-9_]*(?:password|passwd|pwd|secret|token|api_?key|apikey|access_?key|private_?key|client_?secret|credential)s?)["']?\s*[:=]\s*["']?([^\s"',;]{8,})/gi,
    group: 1,
    minEntropy: 3.0,
  },
];

const PLACEHOLDER =
  /^(?:\$\{[^}]*\}|\$[A-Z_]+|%[A-Z_]+%|<[^>]+>|\{\{[^}]*\}\}|x{3,}|\*{3,}|changeme|change_me|password|secret|example|dummy|sample|test|null|none|undefined|true|false|your[_-].*|REPLACE.*|TODO.*|\.\.\.+)$/i;

/** シャノンエントロピー（1 文字あたりのビット） */
export function entropy(s: string) {
  const m = new Map<string, number>();
  for (const c of s) m.set(c, (m.get(c) ?? 0) + 1);
  let h = 0;
  const n = [...s].length;
  for (const k of m.values()) h -= (k / n) * Math.log2(k / n);
  return h;
}

export type SecretFinding = { rule: string; title: string; line: number; column: number; preview: string; fingerprint: string; start: number; end: number };

async function sha256Hex(s: string) {
  const d = new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(s)));
  return Array.from(d, (b) => b.toString(16).padStart(2, '0')).join('');
}

export type ScanOptions = {
  rules?: Rule[];
  /** 既知の誤検知（fingerprint の先頭 16 文字以上）。テスト用のダミーキーなど */
  allowFingerprints?: string[];
  /** この行の印があれば検出しない（gitleaks:allow と同じ考え方） */
  allowComment?: RegExp;
};

export async function scanSecrets(text: string, opts: ScanOptions = {}): Promise<SecretFinding[]> {
  const rules = opts.rules ?? RULES;
  const allowLine = opts.allowComment ?? /secret-scan:allow|gitleaks:allow/;
  const lineStarts = [0];
  for (let i = 0; i < text.length; i++) if (text[i] === '\n') lineStarts.push(i + 1);
  const lineOf = (pos: number) => {
    let lo = 0,
      hi = lineStarts.length - 1;
    while (lo < hi) {
      const mid = (lo + hi + 1) >> 1;
      if (lineStarts[mid]! <= pos) lo = mid;
      else hi = mid - 1;
    }
    return lo;
  };
  const found: SecretFinding[] = [];
  const taken: [number, number][] = [];
  for (const r of rules) {
    const re = new RegExp(r.pattern.source, r.pattern.flags.includes('g') ? r.pattern.flags : r.pattern.flags + 'g');
    for (const m of text.matchAll(re)) {
      const value = r.group ? m[r.group] : m[0];
      if (!value) continue;
      const start = m.index! + (r.group ? m[0].indexOf(value) : 0);
      const end = start + value.length;
      if (taken.some(([a, b]) => start < b && a < end)) continue; // 先に見つかった規則を優先（具体的な規則を前に置く）
      if (r.minEntropy !== undefined && (PLACEHOLDER.test(value) || entropy(value) < r.minEntropy)) continue;
      const ln = lineOf(start);
      const lineText = text.slice(lineStarts[ln], lineStarts[ln + 1] ?? text.length);
      if (allowLine.test(lineText)) continue;
      const fingerprint = await sha256Hex(`${r.id}:${value}`);
      if (opts.allowFingerprints?.some((f) => f.length >= 16 && fingerprint.startsWith(f))) continue;
      taken.push([start, end]);
      found.push({
        rule: r.id,
        title: r.title,
        line: ln + 1,
        column: start - lineStarts[ln]! + 1,
        preview: `${value.slice(0, 4)}…(${value.length} 文字)`,
        fingerprint,
        start,
        end,
      });
    }
  }
  return found.sort((a, b) => a.start - b.start);
}

/** 見つけた秘密を伏せた文字列（ログ・エラー報告・LLM へ渡す前） */
export async function redactSecrets(text: string, opts: ScanOptions & { mask?: (f: SecretFinding) => string } = {}) {
  const fs = await scanSecrets(text, opts);
  let out = '';
  let pos = 0;
  for (const f of fs) {
    out += text.slice(pos, f.start) + (opts.mask ? opts.mask(f) : `[${f.rule}:伏せ字]`);
    pos = f.end;
  }
  return { text: out + text.slice(pos), findings: fs };
}

/** unified diff の追加行だけを検査する（CI でプルリクエストに新しく入った秘密だけを止める） */
export async function scanDiff(diff: string, opts: ScanOptions = {}) {
  const out: (SecretFinding & { file: string; newLine: number })[] = [];
  let file = '';
  let newLine = 0;
  const added: { file: string; line: number; text: string }[] = [];
  for (const l of diff.split('\n')) {
    if (l.startsWith('+++ ')) file = l.slice(4).replace(/^b\//, '');
    else if (l.startsWith('@@')) newLine = Number(/\+(\d+)/.exec(l)?.[1] ?? 0);
    else if (l.startsWith('+')) added.push({ file, line: newLine++, text: l.slice(1) });
    else if (!l.startsWith('-')) newLine++;
  }
  // 秘密鍵のように複数行にまたがるものも拾えるよう、ファイルごとに追加行をつないで調べる
  const byFile = new Map<string, typeof added>();
  for (const a of added) byFile.set(a.file, [...(byFile.get(a.file) ?? []), a]);
  for (const [f, lines] of byFile) {
    for (const x of await scanSecrets(lines.map((l) => l.text).join('\n'), opts)) out.push({ ...x, file: f, newLine: lines[x.line - 1]!.line });
  }
  return out;
}
