/**
 * 品質レビュー（2026-11）で見つかった、取り込み済みスニペットの不具合を修正する。冪等。
 * 修正した箇所は説明の「抽出時の変更」に明記し、source.modified を true にする。
 * Usage: tsx scripts/catalog/review-fixes.ts
 */
import { CatalogStore } from '../../backend/src/catalog/store';

type Fix = { title: string; file: string; from: string; to: string; note: string; /** 指定すると file の内容を丸ごと置き換える（from は無視） */ replaceFile?: string };
const FIXES: Fix[] = [
  {
    title: 'useMounted',
    file: 'useMounted.ts',
    from: `import { useEffect, useState } from "react";`,
    to: `import { useEffect, useRef, useState } from "react";`,
    note: 'useIsMountedRef が再レンダーのたびに別オブジェクトを返し常に false になる不具合を修正（useRef 化）。',
  },
  {
    title: 'useMounted',
    file: 'useMounted.ts',
    from: `export function useIsMountedRef(): React.MutableRefObject<boolean> {
  const isMounted = { current: false } as React.MutableRefObject<boolean>;

  // eslint-disable-next-line react-hooks/rules-of-hooks
  useEffect(() => {`,
    to: `export function useIsMountedRef(): React.MutableRefObject<boolean> {
  const isMounted = useRef(false);

  useEffect(() => {`,
    note: '',
  },
  {
    title: 'useInterval',
    file: 'useInterval.ts',
    from: `import { useEffect, useRef } from "react";`,
    to: `import { useEffect, useRef, useState } from "react";`,
    note: 'useCountdown 内の require("react")（ESM・ブラウザで未定義）を import に変更し、更新関数内の副作用を除去。',
  },
  {
    title: 'useInterval',
    file: 'useInterval.ts',
    from: `  const { useState } = require("react");

  const [remaining, setRemaining] = useState(initialSeconds);
  const [isRunning, setIsRunning] = useState(false);

  useInterval(
    () => {
      setRemaining((prev: number) => {
        if (prev <= 1) {
          setIsRunning(false);
          return 0;
        }
        return prev - 1;
      });
    },
    isRunning ? 1000 : null,
  );`,
    to: `  const [remaining, setRemaining] = useState(initialSeconds);
  const [isRunning, setIsRunning] = useState(false);

  useInterval(
    () => setRemaining((prev: number) => Math.max(0, prev - 1)),
    isRunning ? 1000 : null,
  );

  // 0 秒になったら停止する（状態更新関数の中では副作用を起こさない）
  useEffect(() => {
    if (isRunning && remaining <= 0) setIsRunning(false);
  }, [isRunning, remaining]);`,
    note: '',
  },
  {
    title: 'useKeyPress',
    file: 'useKeyPress.ts',
    from: `      const shiftMatch = normalized.shift ? e.shiftKey : !e.shiftKey;`,
    to: `      // "?" や "/" などの記号キーは、キーボード配列によって Shift の有無が変わるため Shift を問わない
      const isSymbolKey = normalized.key.length === 1 && !/[A-Za-z0-9]/.test(normalized.key);
      const shiftMatch = normalized.shift ? e.shiftKey : isSymbolKey || !e.shiftKey;`,
    note: '記号キー（"?" など）が Shift 押下のため一致しない不具合を修正。',
  },
// ---- セキュリティ系ユーティリティの修正 ----
  {
    title: 'Origin許可リストの照合',
    file: 'allowedOriginMatch.ts',
    from: '',
    to: '',
    note: 'ワイルドカード照合を正規表現から線形時間のグロブ照合へ変更（ReDoS 対策）し、パス・ユーザー情報・クエリを含む Origin は一致させないよう修正。',
    replaceFile: `/**
 * ALLOWED_ORIGINS のエントリ（完全一致または \`*\` ワイルドカード）と Origin の照合。
 * CORS と CSRF で同じルールを使う想定。
 *
 * - Origin は \`scheme://host[:port]\` の形のみ受け付ける。パス・クエリ・フラグメント・ユーザー情報を含む値は
 *   ワイルドカードに一致させない（例: \`https://evil.com/.example.com\` を \`https://*.example.com\` に通さない）。
 * - \`*\` は 0 文字以上の任意の文字列に一致する（例: \`https://*.example.com\`, \`http://localhost:*\`）。
 * - 照合は正規表現を使わない線形時間のグロブ照合。ワイルドカードを多用しても ReDoS にならない。
 */

const ORIGIN_SHAPE = /^[a-z][a-z0-9+.-]*:\\/\\/[^/?#@\\s]+$/i;

export function normalizeCorsOrigin(value: string): string {
  return value.trim().replace(/\\/+$/, '');
}

/** \`*\` だけをワイルドカードとして扱う単純なグロブ照合（O(パターン長 × 文字列長)）。 */
function globMatch(pattern: string, text: string): boolean {
  let p = 0;
  let t = 0;
  let star = -1;
  let mark = 0;
  while (t < text.length) {
    if (p < pattern.length && pattern[p] !== '*' && pattern[p] === text[t]) {
      p++;
      t++;
    } else if (p < pattern.length && pattern[p] === '*') {
      star = p++;
      mark = t;
    } else if (star !== -1) {
      p = star + 1;
      t = ++mark;
    } else {
      return false;
    }
  }
  while (p < pattern.length && pattern[p] === '*') p++;
  return p === pattern.length;
}

export function isOriginMatchingAllowedEntry(requestOrigin: string, allowedEntry: string): boolean {
  const origin = normalizeCorsOrigin(requestOrigin).toLowerCase();
  const allowed = normalizeCorsOrigin(allowedEntry).toLowerCase();
  if (!origin || !allowed) return false;
  if (origin === allowed) return true;
  if (!allowed.includes('*')) return false;
  if (!ORIGIN_SHAPE.test(origin)) return false;
  return globMatch(allowed, origin);
}

export function isOriginInAllowedList(requestOrigin: string, allowedEntries: Iterable<string>): boolean {
  for (const entry of allowedEntries) {
    if (isOriginMatchingAllowedEntry(requestOrigin, entry)) {
      return true;
    }
  }
  return false;
}
`,
  },
  {
    title: 'テキストのHTMLエスケープ',
    file: 'escapeHtml.ts',
    from: '',
    to: '',
    note: 'DOM（document）に依存せず Node / SSR でも動作し、属性値の文脈でも安全になるようクォートもエスケープする実装へ変更。',
    replaceFile: `const HTML_ESCAPES: Record<string, string> = {
  '&': '&amp;',
  '<': '&lt;',
  '>': '&gt;',
  '"': '&quot;',
  "'": '&#39;',
};

/** HTML のテキストノード・属性値の両方に埋め込める形へエスケープする（DOM 不要）。 */
export function escapeHtml(text: string): string {
  return String(text ?? '').replace(/[&<>"']/g, (c) => HTML_ESCAPES[c]);
}
`,
  },
  {
    title: 'CSVセルのエスケープ',
    file: 'csvCell.ts',
    from: '',
    to: '',
    note: 'Excel などで数式として解釈される先頭文字（= + - @ タブ CR）を持つ文字列へ \' を前置する CSV インジェクション対策を追加。',
    replaceFile: `// Excel / Google スプレッドシートで数式として解釈される先頭文字（CSV インジェクション対策の対象）
const FORMULA_START = /^[=+\\-@\\t\\r]/;

/**
 * CSV の 1 セルを二重引用符で囲む。
 * - 内部の \`"\` は \`""\` にエスケープ
 * - 文字列が数式の先頭文字で始まる場合は \`'\` を前置して数式として実行されないようにする
 *   （数値型の負数などはそのまま）
 */
export function escapeCsvCell(value: string | number | null | undefined): string {
  const raw = String(value ?? '');
  const safe = typeof value === 'string' && FORMULA_START.test(raw) ? \`'\${raw}\` : raw;
  return \`"\${safe.replace(/"/g, '""')}"\`;
}

/** 互換用の別名 */
export const wrapInvoiceCsvValue = escapeCsvCell;
`,
  },
  {
    title: '同一オリジンreturnToのサニタイズ',
    file: 'sanitizeReturnPath.ts',
    from: '    return `${resolved.pathname}${resolved.search}${resolved.hash}`;',
    to: `    const result = \`\${resolved.pathname}\${resolved.search}\${resolved.hash}\`;
    // 正規化の結果 "//host" や "/\\\\host" になる入力（例: "/.//evil.com"）は、リダイレクト先として
    // プロトコル相対 URL と解釈され別オリジンへ飛ばされるため拒否する
    if (/^\\/[\\/\\\\]/.test(result)) return null;
    return result;`,
    note: '"/.//evil.com" のように正規化後に "//" で始まる入力がオープンリダイレクトになる不具合を修正。',
  },
  {
    title: 'rate-limit',
    file: 'rate-limit.ts',
    from: `export type RateLimitResult =`,
    to: `/** 期限切れエントリーの掃除を始める件数 */
const SWEEP_THRESHOLD = 5_000;
/** どれだけ攻撃されてもメモリが無制限に増えないよう、保持するキー数に上限を設ける（超えたら古い順に削除） */
const HARD_LIMIT = 100_000;

/** 期限切れのエントリーを削除する（checkRateLimit が件数に応じて自動で呼ぶ）。 */
export function sweepExpiredRateLimits(now: number = Date.now()): void {
  for (const [key, entry] of store) {
    if (now > entry.resetAt) store.delete(key);
  }
}

/** 現在保持しているキー数（監視・テスト用）。 */
export function rateLimitStoreSize(): number {
  return store.size;
}

export type RateLimitResult =`,
    note: '期限切れエントリーが削除されずメモリが増え続ける不具合を修正（自動掃除と件数上限を追加）。',
  },
  {
    title: 'rate-limit',
    file: 'rate-limit.ts',
    from: `  const now = Date.now();
  const entry = store.get(key);
`,
    to: `  const now = Date.now();
  if (store.size >= SWEEP_THRESHOLD) sweepExpiredRateLimits(now);
  while (store.size >= HARD_LIMIT) {
    const oldest = store.keys().next().value;
    if (oldest === undefined) break;
    store.delete(oldest);
  }
  const entry = store.get(key);
`,
    note: '',
  },
  {
    title: 'rateLimitClientIp',
    file: 'rateLimitClientIp.ts',
    from: `  if (isIPv4(raw)) return raw;

  return raw;`,
    to: `  if (isIPv4(raw)) return raw;
  // IPv6 は大文字小文字を区別せず同一視する（表記ゆれでレート制限を回避されないようにする）
  return raw.includes(':') ? raw.toLowerCase() : raw;`,
    note: 'IPv6 の大文字小文字違いが別クライアントとして数えられる不具合を修正。',
  },
  {
    title: 'ログ用の機密値マスキング',
    file: 'maskSensitiveData.ts',
    from: `/(token|password|secret|key)\\s*[:=]\\s*['"]?([^'",\\s]+)/gi,`,
    to: `/(token|password|secret|key)["']?\\s*[:=]\\s*['"]?([^'",\\s}]+)/gi,`,
    note: 'JSON 文字列（"password":"..."）中の値が伏せ字にならない不具合を修正。',
  },
  {
    title: 'HTTPヘッダーのログマスキング',
    file: 'httpLogRedaction.ts',
    from: `  'x-vector-job-events-secret',`,
    to: `  'x-auth-token',
  'x-access-token',
  'x-csrf-token',
  'x-xsrf-token',
  'x-amz-security-token',
  'x-goog-iap-jwt-assertion',`,
    note: '元アプリ固有のヘッダー名を、一般的な認証・CSRF 系ヘッダー名へ置き換え。',
  },
  {
    title: '外部URLのSSRF検査',
    file: 'outboundUrlSafety.ts',
    from: `  if (a === 100 && b >= 64 && b <= 127) return true; // CGNAT`,
    to: `  if (a === 100 && b >= 64 && b <= 127) return true; // CGNAT
  if (a === 192 && b === 0 && (parts[2] === 0 || parts[2] === 2)) return true; // 192.0.0.0/24, TEST-NET-1
  if (a === 198 && (b === 18 || b === 19)) return true; // ベンチマーク用
  if (a === 198 && b === 51 && parts[2] === 100) return true; // TEST-NET-2
  if (a === 203 && b === 0 && parts[2] === 113) return true; // TEST-NET-3
  if (a >= 224) return true; // マルチキャスト・予約・ブロードキャスト`,
    note: '予約済み IPv4 レンジ（マルチキャスト・予約・テスト用）と、IPv4 を埋め込む IPv6（NAT64・6to4・IPv4 互換）・IPv6 マルチキャストの拒否を追加。',
  },
  {
    title: '外部URLのSSRF検査',
    file: 'outboundUrlSafety.ts',
    from: `  if (/^f[cd][0-9a-f]{2}:/i.test(normalized)) return true;`,
    to: `  if (/^f[cd][0-9a-f]{2}:/i.test(normalized)) return true;
  if (/^ff[0-9a-f]{2}:/i.test(normalized)) return true; // マルチキャスト

  // IPv4 を埋め込む形式（NAT64 64:ff9b::/96、IPv4 互換 ::/96、6to4 2002::/16）は埋め込まれた IPv4 を検査する
  const embeddedHex =
    normalized.match(/^(?:64:ff9b::|::)([0-9a-f]{1,4}):([0-9a-f]{1,4})$/i) ??
    normalized.match(/^2002:([0-9a-f]{1,4}):([0-9a-f]{1,4})(?::|$)/i);
  if (embeddedHex) {
    const hi = Number.parseInt(embeddedHex[1], 16);
    const lo = Number.parseInt(embeddedHex[2], 16);
    return octetsBlocked([(hi >>> 8) & 255, hi & 255, (lo >>> 8) & 255, lo & 255]);
  }`,
    note: '',
  },
];

const store = new CatalogStore();
const all = await store.list();
let changed = 0;
for (const fix of FIXES) {
  for (const s of all.filter((x) => x.title === fix.title && !String(x.source?.path ?? '').startsWith('scripts/'))) {
    const file = s.files.find((f) => f.name === fix.file);
    if (!file) continue;
    // Windows 由来の CRLF は、置換の一致のため LF へ正規化する（修正対象のファイルのみ）
    if (fix.replaceFile === undefined && file.code.includes('\r\n') && !file.code.includes(fix.to)) file.code = file.code.replace(/\r\n/g, '\n');
    if (fix.replaceFile !== undefined) {
      if (file.code === fix.replaceFile) continue;
      file.code = fix.replaceFile;
    } else {
      if (file.code.includes(fix.to)) continue;
      if (!file.code.includes(fix.from)) throw Error(`修正対象が見つかりません: ${fix.title}/${fix.file}`);
      file.code = file.code.replace(fix.from, fix.to);
    }
    if (fix.note && !s.description.includes(fix.note)) {
      s.description = s.description.replace('抽出時の変更: 変更なし。', `抽出時の変更: ${fix.note}`);
      if (!s.description.includes(fix.note)) s.description += `\n追加の変更: ${fix.note}`;
    }
    if (s.source) s.source.modified = true;
    await store.write(s);
    changed++;
  }
}
console.log(`fixed ${changed} snippet files`);
