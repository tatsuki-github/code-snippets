/**
 * コマンドラインツールの引数解析。サブコマンド・型つきのオプション（文字列 / 数値 / 真偽 / 複数指定 / 選択肢）・位置引数・ヘルプの自動生成を、外部ライブラリなしで行う。
 * 運用スクリプト・移行ツール・バッチの入口に使う。解析は純粋関数（process に触れない）なので、そのままテストできる。
 * 対応する書き方: --name value / --name=value / -n value / -abc（短い真偽オプションの連結）/ --no-name / --（以降は位置引数）。
 * シェル補完の生成・対話入力・環境変数や設定ファイルの読み込みは扱わない。
 */
export type OptionSpec =
  | { type: 'string'; short?: string; description: string; default?: string; required?: boolean; choices?: readonly string[]; multiple?: false; placeholder?: string }
  | { type: 'string'; short?: string; description: string; multiple: true; choices?: readonly string[]; placeholder?: string }
  | { type: 'number'; short?: string; description: string; default?: number; required?: boolean; min?: number; max?: number; integer?: boolean; placeholder?: string }
  | { type: 'boolean'; short?: string; description: string; default?: boolean };
export type PositionalSpec = { name: string; description: string; required?: boolean; /** 残りの引数をすべて受け取る（最後の 1 つだけ）。 */ variadic?: boolean };
export type CommandSpec = { description: string; options?: Record<string, OptionSpec>; positionals?: readonly PositionalSpec[]; examples?: readonly string[] };
export type CliSpec = CommandSpec & { name: string; version?: string; commands?: Record<string, CommandSpec> };

type ValueOf<O extends OptionSpec> = O extends { type: 'boolean' } ? boolean
  : O extends { type: 'number' } ? (O extends { required: true } | { default: number } ? number : number | undefined)
  : O extends { multiple: true } ? string[]
  : O extends { required: true } | { default: string } ? string : string | undefined;
export type OptionsOf<C extends CommandSpec> = C['options'] extends Record<string, OptionSpec> ? { [K in keyof C['options']]: ValueOf<C['options'][K]> } : Record<string, never>;

export type ParseResult =
  | { kind: 'run'; command: string | null; options: Record<string, string | number | boolean | string[] | undefined>; positionals: Record<string, string | string[] | undefined> }
  | { kind: 'help'; text: string }
  | { kind: 'version'; text: string }
  | { kind: 'error'; message: string; text: string };

/** 使い方の誤り（終了コード 2 にする）。 */
export class CliUsageError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'CliUsageError';
  }
}

const NAME = /^[a-z][a-z0-9]*(?:-[a-z0-9]+)*$/;
const kebab = (key: string) => key.replace(/[A-Z]/g, (c) => `-${c.toLowerCase()}`);
/** 表示幅（全角は 2）で右を埋める。 */
const pad = (s: string, width: number) => s + ' '.repeat(Math.max(0, width - [...s].reduce((a, ch) => a + (ch.charCodeAt(0) > 0xff ? 2 : 1), 0)));

function checkSpec(spec: CliSpec) {
  const check = (label: string, c: CommandSpec) => {
    const shorts = new Set<string>(['h']);
    for (const [key, o] of Object.entries(c.options ?? {})) {
      const flag = kebab(key);
      if (!NAME.test(flag) || flag === 'help' || flag === 'version' || flag.startsWith('no-')) throw new TypeError(`${label}: オプション名が不正です: ${key}`);
      if (o.short !== undefined) {
        if (!/^[a-zA-Z]$/.test(o.short) || shorts.has(o.short)) throw new TypeError(`${label}: 短い名前が不正か重複しています: -${o.short}`);
        shorts.add(o.short);
      }
      if (o.type === 'boolean' && (o as { required?: boolean }).required) throw new TypeError(`${label}: 真偽オプション --${flag} は必須にできません`);
    }
    const ps = c.positionals ?? [];
    ps.forEach((p, i) => {
      if (p.variadic && i !== ps.length - 1) throw new TypeError(`${label}: 可変長の位置引数は最後に置いてください: ${p.name}`);
      if (p.required && ps.slice(0, i).some((q) => !q.required)) throw new TypeError(`${label}: 必須の位置引数は省略可能なものより前に置いてください: ${p.name}`);
    });
  };
  check(spec.name, spec);
  for (const [name, c] of Object.entries(spec.commands ?? {})) {
    if (!NAME.test(name) || name === 'help') throw new TypeError(`コマンド名が不正です: ${name}`);
    if (spec.positionals?.length) throw new TypeError('サブコマンドと、全体の位置引数は同時に使えません');
    check(`${spec.name} ${name}`, c);
  }
}

/** ヘルプの文面を作る。command を渡すとそのサブコマンドのヘルプ。 */
export function formatHelp(spec: CliSpec, command?: string): string {
  const c = command ? spec.commands?.[command] : spec;
  if (!c) throw new TypeError(`未定義のコマンドです: ${command}`);
  const options: Record<string, OptionSpec> = command ? { ...spec.options, ...c.options } : (c.options ?? {});
  const positionals = c.positionals ?? [];
  const hasCommands = !command && Object.keys(spec.commands ?? {}).length > 0;
  const usage = [spec.name, command, hasCommands ? '<コマンド>' : '', Object.keys(options).length ? '[オプション]' : '', ...positionals.map((p) => { const n = `${p.name}${p.variadic ? '...' : ''}`; return p.required ? `<${n}>` : `[${n}]`; })].filter(Boolean).join(' ');
  const lines = [c.description, '', `使い方: ${usage}`];
  const table = (title: string, rows: [string, string][]) => {
    if (!rows.length) return;
    const width = Math.max(...rows.map(([l]) => l.length)) + 2;
    lines.push('', `${title}:`, ...rows.map(([l, d]) => `  ${pad(l, width)}${d}`.trimEnd()));
  };
  if (hasCommands) table('コマンド', Object.entries(spec.commands!).map(([n, s]) => [n, s.description]));
  table('引数', positionals.map((p) => [p.name, `${p.description}${p.required ? '（必須）' : ''}`]));
  table('オプション', [
    ...Object.entries(options).map(([key, o]): [string, string] => {
      const flag = `${o.short ? `-${o.short}, ` : '    '}--${kebab(key)}${o.type === 'boolean' ? '' : ` <${o.placeholder ?? (o.type === 'number' ? '数値' : '値')}>`}`;
      const notes = [
        'choices' in o && o.choices ? `選択肢: ${o.choices.join(' / ')}` : '',
        'multiple' in o && o.multiple ? '複数指定可' : '',
        'required' in o && o.required ? '必須' : '',
        'default' in o && o.default !== undefined && o.default !== false ? `既定: ${o.default}` : '',
        o.type === 'boolean' && o.default === true ? `既定: 有効（--no-${kebab(key)} で無効）` : '',
      ].filter(Boolean);
      return [flag, o.description + (notes.length ? `（${notes.join('、')}）` : '')];
    }),
    ['-h, --help', 'この説明を表示する'],
    ...(spec.version && !command ? [['    --version', 'バージョンを表示する'] as [string, string]] : []),
  ]);
  if (c.examples?.length) lines.push('', '例:', ...c.examples.map((e) => `  ${e}`));
  if (hasCommands) lines.push('', `各コマンドの説明: ${spec.name} <コマンド> --help`);
  return lines.join('\n');
}

function convert(flag: string, o: OptionSpec, raw: string): string | number {
  if (o.type === 'number') {
    const n = Number(raw);
    if (raw.trim() === '' || !Number.isFinite(n)) throw new CliUsageError(`${flag} には数値を指定してください: ${raw}`);
    if (o.integer && !Number.isInteger(n)) throw new CliUsageError(`${flag} には整数を指定してください: ${raw}`);
    if ((o.min !== undefined && n < o.min) || (o.max !== undefined && n > o.max)) throw new CliUsageError(`${flag} は ${o.min ?? '-∞'}〜${o.max ?? '∞'} の範囲で指定してください: ${raw}`);
    return n;
  }
  if ('choices' in o && o.choices && !o.choices.includes(raw)) throw new CliUsageError(`${flag} は ${o.choices.join(' / ')} のいずれかを指定してください: ${raw}`);
  return raw;
}

/** 引数（process.argv.slice(2) に相当）を解析する。例外は投げず、結果の種類で返す。 */
export function parseArgs(spec: CliSpec, argv: readonly string[]): ParseResult {
  checkSpec(spec);
  let command: string | null = null;
  try {
    const commands = spec.commands ?? {};
    const hasCommands = Object.keys(commands).length > 0;
    const args = [...argv];
    if (hasCommands) {
      const first = args[0];
      if (first === undefined || first === '-h' || first === '--help') return { kind: 'help', text: formatHelp(spec) };
      if (first === '--version' && spec.version) return { kind: 'version', text: spec.version };
      if (first === 'help') {
        const target = args[1];
        if (target !== undefined && !Object.hasOwn(commands, target)) throw new CliUsageError(`未定義のコマンドです: ${target}`);
        return { kind: 'help', text: formatHelp(spec, target) };
      }
      if (first.startsWith('-')) throw new CliUsageError(`コマンドを先に指定してください（${Object.keys(commands).join(' / ')}）`);
      if (!Object.hasOwn(commands, first)) throw new CliUsageError(`未定義のコマンドです: ${first}`);
      command = first;
      args.shift();
    }
    const c = command ? commands[command]! : spec;
    const defs: Record<string, OptionSpec> = command ? { ...spec.options, ...c.options } : (c.options ?? {});
    const byFlag = new Map(Object.entries(defs).map(([key, o]) => [kebab(key), [key, o] as const]));
    const byShort = new Map(Object.entries(defs).filter(([, o]) => o.short).map(([key, o]) => [o.short!, [key, o] as const]));
    const options: Record<string, string | number | boolean | string[] | undefined> = {};
    const seen = new Set<string>();
    const rest: string[] = [];
    const assign = (key: string, o: OptionSpec, flag: string, raw: string) => {
      const value = convert(flag, o, raw);
      if ('multiple' in o && o.multiple) { (options[key] ??= []) as string[]; (options[key] as string[]).push(value as string); return; }
      if (seen.has(key)) throw new CliUsageError(`${flag} が複数回指定されています`);
      seen.add(key);
      options[key] = value;
    };
    for (let i = 0; i < args.length; i++) {
      const a = args[i]!;
      if (a === '--') { rest.push(...args.slice(i + 1)); break; }
      if (a === '-h' || a === '--help') return { kind: 'help', text: formatHelp(spec, command ?? undefined) };
      if (a === '--version' && spec.version && !command) return { kind: 'version', text: spec.version };
      if (a.startsWith('--')) {
        const eq = a.indexOf('=');
        const name = a.slice(2, eq < 0 ? undefined : eq);
        const negated = name.startsWith('no-') && byFlag.get(name.slice(3))?.[1].type === 'boolean';
        const found = byFlag.get(negated ? name.slice(3) : name);
        if (!found) throw new CliUsageError(`未定義のオプションです: --${name}`);
        const [key, o] = found;
        if (o.type === 'boolean') {
          if (eq >= 0) throw new CliUsageError(`--${name} に値は指定できません`);
          if (seen.has(key)) throw new CliUsageError(`--${kebab(key)} が複数回指定されています`);
          seen.add(key);
          options[key] = !negated;
        } else {
          const raw = eq >= 0 ? a.slice(eq + 1) : args[++i];
          if (raw === undefined || (eq < 0 && raw.startsWith('-') && !(o.type === 'number' && /^-\d/.test(raw)))) throw new CliUsageError(`--${name} に値が必要です`);
          assign(key, o, `--${name}`, raw);
        }
      } else if (a.startsWith('-') && a.length > 1 && !/^-\d/.test(a)) {
        for (let k = 1; k < a.length; k++) {
          const found = byShort.get(a[k]!);
          if (!found) throw new CliUsageError(`未定義のオプションです: -${a[k]}`);
          const [key, o] = found;
          if (o.type === 'boolean') {
            if (seen.has(key)) throw new CliUsageError(`-${a[k]} が複数回指定されています`);
            seen.add(key);
            options[key] = true;
            continue;
          }
          // 値を取る短いオプション: -n5 / -n 5（連結の最後にだけ置ける）
          const attached = a.slice(k + 1);
          const raw = attached !== '' ? attached : args[++i];
          if (raw === undefined || (attached === '' && raw.startsWith('-') && !(o.type === 'number' && /^-\d/.test(raw)))) throw new CliUsageError(`-${a[k]} に値が必要です`);
          assign(key, o, `-${a[k]}`, raw);
          break;
        }
      } else rest.push(a);
    }
    for (const [key, o] of Object.entries(defs)) {
      if (options[key] !== undefined) continue;
      if (o.type === 'boolean') options[key] = o.default ?? false;
      else if ('multiple' in o && o.multiple) options[key] = [];
      else if ('default' in o && o.default !== undefined) options[key] = o.default;
      else if ('required' in o && o.required) throw new CliUsageError(`--${kebab(key)} は必須です`);
    }
    const positionals: Record<string, string | string[] | undefined> = {};
    const specs = c.positionals ?? [];
    specs.forEach((p, i) => {
      if (p.variadic) {
        const values = rest.slice(i);
        if (p.required && !values.length) throw new CliUsageError(`引数 <${p.name}> が必要です`);
        positionals[p.name] = values;
      } else {
        if (p.required && rest[i] === undefined) throw new CliUsageError(`引数 <${p.name}> が必要です`);
        positionals[p.name] = rest[i];
      }
    });
    if (!specs.some((p) => p.variadic) && rest.length > specs.length) throw new CliUsageError(`余分な引数があります: ${rest.slice(specs.length).join(' ')}`);
    return { kind: 'run', command, options, positionals };
  } catch (error) {
    if (!(error instanceof CliUsageError)) throw error;
    return { kind: 'error', message: error.message, text: `エラー: ${error.message}\n\n${formatHelp(spec, command ?? undefined)}` };
  }
}

export type CliIo = { stdout: (text: string) => void; stderr: (text: string) => void };
export type Handler = (input: Extract<ParseResult, { kind: 'run' }>, io: CliIo) => number | void | Promise<number | void>;

/**
 * 解析して実行し、終了コードを返す（0: 成功 / 1: 実行時の失敗 / 2: 使い方の誤り）。
 * ヘルプとバージョンは標準出力、エラーは標準エラーへ出す。handler が CliUsageError を投げた場合も 2 を返す。
 */
export async function runCli(spec: CliSpec, argv: readonly string[], handler: Handler, io: CliIo): Promise<number> {
  const parsed = parseArgs(spec, argv);
  if (parsed.kind === 'help' || parsed.kind === 'version') { io.stdout(parsed.text); return 0; }
  if (parsed.kind === 'error') { io.stderr(parsed.text); return 2; }
  try {
    return (await handler(parsed, io)) ?? 0;
  } catch (error) {
    if (error instanceof CliUsageError) { io.stderr(`エラー: ${error.message}`); return 2; }
    io.stderr(`エラー: ${error instanceof Error ? error.message : String(error)}`);
    return 1;
  }
}
