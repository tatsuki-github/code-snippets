/**
 * メールアドレスの正規化と重複判定。会員登録の重複チェック・名寄せ・使い捨てアドレスの拒否に使う。
 * 表示用に保存するアドレスは元の綴りのまま、重複判定には uniqueKey を使う。外部ライブラリ不要。
 */
export class EmailError extends Error {}

const LOCAL_RE = /^[A-Za-z0-9!#$%&'*+/=?^_`{|}~.-]+$/;
export type Parsed = { local: string; domain: string };

/** 構文を調べて分割する（RFC の全部ではなく、実運用で届くアドレスの範囲）。ドメインは小文字・IDN は punycode */
export function parseEmail(input: string): Parsed {
  const s = input.normalize('NFKC').trim(); // 全角の ＠ や英数字を半角へ
  const at = s.lastIndexOf('@');
  if (at < 1 || at === s.length - 1 || s.length > 254) throw new EmailError('メールアドレスの形式が正しくありません');
  const local = s.slice(0, at), rawDomain = s.slice(at + 1);
  if (local.length > 64 || !LOCAL_RE.test(local) || local.startsWith('.') || local.endsWith('.') || local.includes('..')) throw new EmailError('@ の前の形式が正しくありません');
  let domain: string;
  try {
    domain = new URL(`http://${rawDomain}`).hostname; // 小文字化と punycode 変換
  } catch {
    throw new EmailError('ドメインの形式が正しくありません');
  }
  if (!domain.includes('.') || domain.startsWith('.') || domain.endsWith('.') || /[^a-z0-9.-]/.test(domain) || domain.split('.').some((l) => !l || l.length > 63 || l.startsWith('-') || l.endsWith('-'))) throw new EmailError('ドメインの形式が正しくありません');
  return { local, domain };
}

const GMAIL = new Set(['gmail.com', 'googlemail.com']);
export type NormalizeOptions = {
  /** + 以降のタグを取り除くドメイン（既定: Gmail 系・iCloud・Outlook・Fastmail）。'all' で全ドメイン */
  stripPlusFor?: string[] | 'all';
};
const PLUS_DOMAINS = ['gmail.com', 'icloud.com', 'me.com', 'outlook.com', 'hotmail.com', 'live.com', 'fastmail.com'];

/** 同じ受信箱に届くアドレスを同じ文字列にする（重複判定のキー）。ローカル部は小文字化 */
export function uniqueKey(input: string, o: NormalizeOptions = {}): string {
  const { local, domain: d } = parseEmail(input);
  let domain = d === 'googlemail.com' ? 'gmail.com' : d;
  let l = local.toLowerCase();
  const strip = o.stripPlusFor === 'all' || (o.stripPlusFor ?? PLUS_DOMAINS).includes(domain);
  if (strip) l = l.replace(/\+.*$/, '') || local.toLowerCase();
  if (GMAIL.has(domain)) l = l.replace(/\./g, ''); // Gmail はドットを無視する
  return `${l}@${domain}`;
}

/** 表示・保存用: ドメインだけ小文字・punycode にして、ローカル部は元のまま */
export function canonicalEmail(input: string): string {
  const { local, domain } = parseEmail(input);
  return `${local}@${domain}`;
}

/** 使い捨てアドレスのドメインか（list は自分で管理する一覧。サブドメインも対象） */
export function isDisposable(input: string, list: Iterable<string>): boolean {
  const { domain } = parseEmail(input);
  const set = new Set([...list].map((d) => d.toLowerCase()));
  const labels = domain.split('.');
  return labels.some((_, i) => set.has(labels.slice(i).join('.')));
}
