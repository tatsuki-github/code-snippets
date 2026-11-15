import { createInterface } from 'node:readline';
import type { Readable, Writable } from 'node:stream';

// ---------------------------------------------------------------- 色（NO_COLOR / FORCE_COLOR / 非 TTY を尊重）
export interface ColorEnv {
  env?: Record<string, string | undefined>;
  isTTY?: boolean;
}
/** 色を出してよいか。NO_COLOR（空でない）→ なし、FORCE_COLOR（0 以外）→ あり、TERM=dumb → なし、それ以外は TTY のときだけ。 */
export const supportsColor = ({ env = process.env, isTTY = process.stdout.isTTY }: ColorEnv = {}): boolean => {
  if (env.NO_COLOR) return false;
  if (env.FORCE_COLOR !== undefined && env.FORCE_COLOR !== '' && env.FORCE_COLOR !== '0' && env.FORCE_COLOR !== 'false') return true;
  if (env.TERM === 'dumb') return false;
  return Boolean(isTTY);
};

const CODES = { bold: [1, 22], dim: [2, 22], italic: [3, 23], underline: [4, 24], red: [31, 39], green: [32, 39], yellow: [33, 39], blue: [34, 39], magenta: [35, 39], cyan: [36, 39], gray: [90, 39] } as const;
export type Style = keyof typeof CODES;
export type Colors = Record<Style, (text: string) => string>;
/** 入れ子にしても壊れない（内側の終了コードのあとに外側を再開する）色付け。enabled が false なら何もしない。 */
export const createColors = (enabled: boolean): Colors => {
  const out = {} as Colors;
  for (const [name, [open, close]] of Object.entries(CODES) as [Style, readonly [number, number]][]) {
    const o = `\u001b[${open}m`;
    const c = `\u001b[${close}m`;
    out[name] = enabled ? (text) => `${o}${String(text).split(c).join(c + o)}${c}` : (text) => String(text);
  }
  return out;
};

/** ANSI のエスケープ（色・カーソル・OSC のハイパーリンク）を取り除く。 */
export const stripAnsi = (s: string): string => s.replace(/\u001b\[[0-?]*[ -/]*[@-~]|\u001b\][^\u0007\u001b]*(?:\u0007|\u001b\\)/g, '');

// ---------------------------------------------------------------- 表示幅（日本語・絵文字は 2 桁）
const isWide = (cp: number): boolean =>
  (cp >= 0x1100 && cp <= 0x115f) || (cp >= 0x2e80 && cp <= 0xa4cf) || (cp >= 0xac00 && cp <= 0xd7a3) || (cp >= 0xf900 && cp <= 0xfaff) ||
  (cp >= 0xfe30 && cp <= 0xfe6f) || (cp >= 0xff00 && cp <= 0xff60) || (cp >= 0xffe0 && cp <= 0xffe6) || (cp >= 0x1f300 && cp <= 0x1f64f) ||
  (cp >= 0x1f900 && cp <= 0x1f9ff) || (cp >= 0x20000 && cp <= 0x3fffd);
const charWidth = (ch: string): number => {
  const cp = ch.codePointAt(0)!;
  if (cp < 32 || (cp >= 0x7f && cp < 0xa0)) return 0;
  if (/^[\p{M}​-‍︀-️]$/u.test(ch)) return 0;
  return isWide(cp) ? 2 : 1;
};
/** 端末での表示幅（ANSI は数えない。全角・絵文字は 2、結合文字・ゼロ幅は 0）。 */
export const visibleWidth = (s: string): number => {
  let w = 0;
  for (const ch of stripAnsi(s)) w += charWidth(ch);
  return w;
};
/** 表示幅で右側を空白で埋める。 */
export const padEndWidth = (s: string, width: number): string => s + ' '.repeat(Math.max(0, width - visibleWidth(s)));
/** 表示幅が width に収まるように切り詰める（全角の途中では切らない）。ANSI は取り除く。 */
export const truncateWidth = (s: string, width: number, ellipsis = '…'): string => {
  const plain = stripAnsi(s);
  if (visibleWidth(plain) <= width) return plain;
  const room = Math.max(0, width - visibleWidth(ellipsis));
  let out = '';
  let w = 0;
  for (const ch of plain) {
    const cw = charWidth(ch);
    if (w + cw > room) break;
    out += ch;
    w += cw;
  }
  return out + ellipsis;
};

export interface TableOptions {
  header?: string[];
  align?: ('left' | 'right')[];
  maxColWidth?: number;
  gap?: string;
}
/** 日本語を含んでも桁がそろう表。セル内の改行は空白にする。 */
export const renderTable = (rows: (string | number | null | undefined)[][], { header, align = [], maxColWidth = 60, gap = '  ' }: TableOptions = {}): string => {
  const clean = (v: unknown) => truncateWidth(String(v ?? '').replace(/[\r\n\t]+/g, ' '), maxColWidth);
  const all = [...(header ? [header] : []), ...rows].map((r) => r.map(clean));
  const cols = Math.max(0, ...all.map((r) => r.length));
  const widths = Array.from({ length: cols }, (_, i) => Math.max(0, ...all.map((r) => visibleWidth(r[i] ?? ''))));
  return all
    .map((r) => widths.map((w, i) => {
      const cell = r[i] ?? '';
      return align[i] === 'right' ? ' '.repeat(w - visibleWidth(cell)) + cell : padEndWidth(cell, w);
    }).join(gap).trimEnd())
    .join('\n');
};

// ---------------------------------------------------------------- 数値の整形・進捗
export const formatBytes = (n: number): string => {
  if (!Number.isFinite(n) || n < 0) return '?';
  const units = ['B', 'KB', 'MB', 'GB', 'TB', 'PB'];
  let v = n;
  let i = 0;
  while (v >= 1024 && i < units.length - 1) {
    v /= 1024;
    i++;
  }
  return `${i === 0 ? v : v.toFixed(v < 10 ? 2 : v < 100 ? 1 : 0)} ${units[i]}`;
};
export const formatDuration = (ms: number): string => {
  if (!Number.isFinite(ms) || ms < 0) return '?';
  const s = Math.round(ms / 1000);
  if (s < 60) return `${s}秒`;
  const m = Math.floor(s / 60);
  if (m < 60) return `${m}分${String(s % 60).padStart(2, '0')}秒`;
  return `${Math.floor(m / 60)}時間${String(m % 60).padStart(2, '0')}分`;
};
/** 例: `[=======>            ] 35%  7/20`。total が 0・current が範囲外・NaN でも壊れない。 */
export const renderProgressBar = (current: number, total: number, { width = 30, label = '' }: { width?: number; label?: string } = {}): string => {
  const cur = total > 0 && Number.isFinite(current) ? Math.min(total, Math.max(0, current)) : 0;
  const filled = total > 0 ? Math.floor((cur * width) / total) : 0; // 整数で計算（0.29 * 100 が 28.999… になるため）
  const head = filled < width && filled > 0 ? '>' : '';
  const bar = '='.repeat(Math.max(0, filled - head.length)) + head + ' '.repeat(Math.max(0, width - filled));
  const pct = `${total > 0 ? Math.floor((cur * 100) / total) : 0}%`.padStart(4);
  return `${label ? label + ' ' : ''}[${bar}]${pct}  ${Math.min(Math.max(0, current || 0), total)}/${total}`;
};

export interface ProgressOptions {
  out?: Writable;
  isTTY?: boolean;
  total: number;
  label?: string;
  width?: number;
  /** 非 TTY（CI のログ）では、この割合（%）ごとに 1 行だけ出す。 */
  stepPercent?: number;
  now?: () => number;
  /** TTY での再描画の最小間隔（ms）。 */
  minIntervalMs?: number;
}
/** TTY では同じ行を書き換え、非 TTY（ログ・パイプ）では改行つきで間引いて出す。 */
export class Progress {
  private last = -Infinity;
  private lastPct = -1;
  private done = false;
  constructor(private readonly o: ProgressOptions) {}
  update(current: number): void {
    if (this.done) return;
    const { total } = this.o;
    const out = this.o.out ?? process.stderr;
    const tty = this.o.isTTY ?? Boolean((out as { isTTY?: boolean }).isTTY);
    const now = (this.o.now ?? Date.now)();
    const pct = total > 0 ? Math.floor((Math.min(Math.max(current, 0), total) * 100) / total) : 0; // 整数で計算（29/100*100 が 28.999… になるため）
    if (tty) {
      if (now - this.last < (this.o.minIntervalMs ?? 80) && current < total) return;
      this.last = now;
      out.write(`\r\u001b[2K${renderProgressBar(current, total, { width: this.o.width, label: this.o.label })}`);
    } else {
      const step = this.o.stepPercent ?? 10;
      if (pct - this.lastPct < step && current < total) return;
      this.lastPct = pct;
      out.write(`${renderProgressBar(current, total, { width: this.o.width, label: this.o.label })}\n`);
    }
  }
  /** 最後に行を確定する（TTY では改行を出す）。 */
  finish(): void {
    if (this.done) return;
    this.done = true;
    const out = this.o.out ?? process.stderr;
    if (this.o.isTTY ?? Boolean((out as { isTTY?: boolean }).isTTY)) out.write('\n');
  }
}

// ---------------------------------------------------------------- 対話（入力・出力を差し替えられる）
export class PromptClosedError extends Error {
  constructor(question: string) {
    super(`入力が終了しました（質問: ${question}）。非対話の実行では --yes や引数で値を渡してください。`);
    this.name = 'PromptClosedError';
  }
}
export interface Prompter {
  ask(question: string, options?: { default?: string; validate?: (v: string) => string | null; maxAttempts?: number }): Promise<string>;
  confirm(question: string, options?: { default?: boolean }): Promise<boolean>;
  select<T extends string>(question: string, choices: readonly T[], options?: { default?: T }): Promise<T>;
  close(): void;
}
/** 1 行ずつ読む対話。入力が終わったら（EOF）既定値があればそれを返し、なければ PromptClosedError。 */
export const createPrompter = ({ input = process.stdin, output = process.stdout }: { input?: Readable; output?: Writable } = {}): Prompter => {
  const rl = createInterface({ input, terminal: false });
  const queue: string[] = [];
  const waiters: ((v: string | null) => void)[] = [];
  let closed = false;
  rl.on('line', (line) => {
    const w = waiters.shift();
    if (w) w(line);
    else queue.push(line);
  });
  rl.on('close', () => {
    closed = true;
    for (const w of waiters.splice(0)) w(null);
  });
  const next = (): Promise<string | null> => {
    if (queue.length) return Promise.resolve(queue.shift()!);
    if (closed) return Promise.resolve(null);
    return new Promise((resolve) => waiters.push(resolve));
  };
  const ask: Prompter['ask'] = async (question, { default: def, validate, maxAttempts = 3 } = {}) => {
    for (let attempt = 0; attempt < maxAttempts; attempt++) {
      output.write(`${question}${def !== undefined ? ` [${def}]` : ''}: `);
      const line = await next();
      if (line === null) {
        output.write('\n');
        if (def !== undefined) return def;
        throw new PromptClosedError(question);
      }
      const value = line.trim() === '' && def !== undefined ? def : line.trim();
      const err = validate?.(value) ?? null;
      if (err === null) return value;
      output.write(`  ${err}\n`);
    }
    throw new Error(`入力が ${maxAttempts} 回続けて正しくありませんでした（質問: ${question}）。`);
  };
  return {
    ask,
    async confirm(question, { default: def } = {}) {
      const hint = def === undefined ? 'y/n' : def ? 'Y/n' : 'y/N';
      const answer = await ask(`${question} (${hint})`, {
        default: def === undefined ? undefined : def ? 'y' : 'n',
        validate: (v) => (/^(y|yes|はい|n|no|いいえ)$/i.test(v) ? null : 'y か n で答えてください'),
      });
      return /^(y|yes|はい)$/i.test(answer);
    },
    async select(question, choices, { default: def } = {}) {
      output.write(`${question}\n${choices.map((c, i) => `  ${i + 1}) ${c}`).join('\n')}\n`);
      const defIndex = def === undefined ? undefined : String(choices.indexOf(def) + 1);
      const answer = await ask('番号', {
        default: defIndex,
        validate: (v) => (/^\d+$/.test(v) && Number(v) >= 1 && Number(v) <= choices.length ? null : `1〜${choices.length} の番号で答えてください`),
      });
      return choices[Number(answer) - 1]!;
    },
    close: () => rl.close(),
  };
};

/** 標準入力（パイプ）を全部読む。上限を超えたら例外にして、メモリを使い切らない。 */
export const readAllInput = async (input: Readable = process.stdin, { maxBytes = 64 * 1024 * 1024 }: { maxBytes?: number } = {}): Promise<string> => {
  const decoder = new TextDecoder('utf-8');
  let total = 0;
  let text = '';
  for await (const chunk of input as AsyncIterable<Buffer | string>) {
    const buf = typeof chunk === 'string' ? Buffer.from(chunk) : chunk;
    total += buf.length;
    if (total > maxBytes) throw new Error(`入力が上限（${formatBytes(maxBytes)}）を超えました。`);
    text += decoder.decode(buf, { stream: true });
  }
  return (text + decoder.decode()).replace(/^\uFEFF/, '');
};
/** 標準入力を 1 行ずつ処理する（巨大な入力でもメモリは一定）。 */
export async function* readInputLines(input: Readable = process.stdin): AsyncGenerator<string> {
  const rl = createInterface({ input, crlfDelay: Infinity });
  let first = true;
  for await (const line of rl) {
    yield first ? line.replace(/^\uFEFF/, '') : line;
    first = false;
  }
}

// ---------------------------------------------------------------- 終了コードとエラーの扱い
export const EXIT = { OK: 0, FAILURE: 1, USAGE: 2, NO_INPUT: 66, UNAVAILABLE: 69, SOFTWARE: 70, IO_ERROR: 74, TEMP_FAIL: 75, NO_PERM: 77, CONFIG: 78, SIGINT: 130, SIGTERM: 143 } as const;
/** 終了コードを指定できるエラー（使い方の誤りは USAGE など）。 */
export class CliError extends Error {
  constructor(message: string, readonly exitCode: number = EXIT.FAILURE, readonly hint?: string) {
    super(message);
    this.name = 'CliError';
  }
}
export interface RunMainOptions {
  err?: Writable;
  exit?: (code: number) => void;
  debug?: boolean;
  name?: string;
}
/** main を実行し、例外を 1 行のメッセージと終了コードにする（DEBUG ならスタックも）。パイプが閉じられた（| head）EPIPE は静かに終わる。 */
export const runMain = async (main: () => Promise<number | void>, { err = process.stderr, exit = (c) => process.exit(c), debug = Boolean(process.env.DEBUG), name = '' }: RunMainOptions = {}): Promise<void> => {
  try {
    const code = await main();
    exit(typeof code === 'number' ? code : EXIT.OK);
  } catch (e) {
    const error = e as NodeJS.ErrnoException;
    if (error?.code === 'EPIPE') return exit(EXIT.OK);
    const prefix = name ? `${name}: ` : '';
    if (e instanceof CliError) {
      err.write(`${prefix}${e.message}\n${e.hint ? `  ヒント: ${e.hint}\n` : ''}`);
      if (debug && e.stack) err.write(`${e.stack}\n`);
      return exit(e.exitCode);
    }
    err.write(`${prefix}予期しないエラー: ${error?.message ?? String(e)}\n`);
    if (debug && error?.stack) err.write(`${error.stack}\n`);
    exit(EXIT.FAILURE);
  }
};

// ---------------------------------------------------------------- シェル補完（bash / zsh / fish）
export interface CompletionSpec {
  name: string;
  options?: string[];
  commands?: { name: string; options?: string[] }[];
}
const SAFE = /^[A-Za-z0-9][A-Za-z0-9._:-]*$/;
const safeWord = (w: string): string => {
  const bare = w.replace(/^-{1,2}/, '');
  if (!SAFE.test(bare) || !/^-{0,2}[A-Za-z0-9]/.test(w)) throw new Error(`補完に使えない名前です: ${JSON.stringify(w)}`);
  return w;
};
/** 補完スクリプトを生成する。名前は英数字・ . _ : - だけ許し、シェルへの注入を防ぐ。 */
export const generateCompletion = (shell: 'bash' | 'zsh' | 'fish', spec: CompletionSpec): string => {
  const name = safeWord(spec.name);
  const top = (spec.options ?? []).map(safeWord);
  const cmds = (spec.commands ?? []).map((c) => ({ name: safeWord(c.name), options: (c.options ?? []).map(safeWord) }));
  const fn = `_${name.replace(/[^A-Za-z0-9_]/g, '_')}_complete`;
  if (shell === 'fish') {
    return [
      `complete -c ${name} -f`,
      ...(top.length ? [`complete -c ${name} -n '__fish_use_subcommand' -a '${top.join(' ')}'`] : []),
      ...cmds.map((c) => `complete -c ${name} -n '__fish_use_subcommand' -a '${c.name}'`),
      ...cmds.filter((c) => c.options.length).map((c) => `complete -c ${name} -n '__fish_seen_subcommand_from ${c.name}' -a '${c.options.join(' ')}'`),
      '',
    ].join('\n');
  }
  const cases = cmds.map((c) => `    ${c.name}) opts="${[...c.options, ...top].join(' ')}" ;;`).join('\n');
  const body = [
    `${fn}() {`,
    '  local cur="${COMP_WORDS[COMP_CWORD]}" cmd="${COMP_WORDS[1]}" opts=""',
    `  if [ "$COMP_CWORD" -le 1 ]; then opts="${[...cmds.map((c) => c.name), ...top].join(' ')}"`,
    '  else',
    '    case "$cmd" in',
    cases,
    `      *) opts="${top.join(' ')}" ;;`,
    '    esac',
    '  fi',
    '  COMPREPLY=( $(compgen -W "$opts" -- "$cur") )',
    '}',
  ].join('\n');
  return shell === 'bash' ? `${body}\ncomplete -F ${fn} ${name}\n` : `#compdef ${name}\nautoload -U +X bashcompinit && bashcompinit\n${body}\ncomplete -F ${fn} ${name}\n`;
};
