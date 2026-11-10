/** 外部から渡された URL へ自サーバーが接続してよいか（SSRF 対策）の判定。IP リテラル・ホスト名の検査、https 限定とポート制限、DNS 解決後の IP の検査。 */
/** IPv4 リテラルが公開アドレスか（ループバック・プライベート・リンクローカル(クラウドのメタデータ 169.254.169.254)・CGNAT・予約済み・マルチキャストを除く）。 */
export function isPublicIPv4(host: string): boolean {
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

/** https のみ・既定ポート(443)のみ・公開アドレスのみ。Webhook の宛先のように、利用者が登録した URL へサーバーから送信するときに使う。allowedPorts で例外を許可。 */
export function isPublicHttpsUrl(raw: string, o: { allowedPorts?: readonly number[] } = {}): boolean {
  if (!isPublicHttpUrl(raw)) return false;
  const u = new URL(raw);
  if (u.protocol !== 'https:') return false;
  const port = u.port === '' ? 443 : Number(u.port);
  return port === 443 || (o.allowedPorts ?? []).includes(port);
}

/** IP アドレス(文字列)が公開アドレスか。IPv4 / IPv6 のどちらも判定する。 */
export function isPublicIp(ip: string): boolean {
  const host = ip.includes(':') ? `[${ip}]` : ip;
  return isPublicHttpUrl(`http://${host}/`);
}

/**
 * DNS 解決の結果まで検査する: ホスト名が内部の IP（127.0.0.1・10.x・169.254.169.254 など）に解決されるなら拒否する（公開名で内部へ向ける DNS リバインディングへの対策）。
 * resolve は ホスト名 → IP の一覧（Node の `dns.promises.lookup(host, { all: true })` の結果から address を取り出す関数など）。
 * 検査した IP と実際に接続する IP が同じでなければ意味がないため、可能なら「検査した IP へ直接接続する」fetch を併用すること（検査後に DNS が変わる余地が残る）。
 */
export async function resolvesToPublic(raw: string, resolve: (host: string) => Promise<string[]>): Promise<{ ok: boolean; addresses: string[] }> {
  if (!isPublicHttpUrl(raw)) return { ok: false, addresses: [] };
  const host = new URL(raw).hostname.replace(/^\[|\]$/g, '');
  if (/^[\d.]+$/.test(host) || host.includes(':')) return { ok: true, addresses: [host] }; // IP リテラルは検査済み
  let addresses: string[];
  try {
    addresses = await resolve(host);
  } catch {
    return { ok: false, addresses: [] };
  }
  return { ok: addresses.length > 0 && addresses.every(isPublicIp), addresses };
}
