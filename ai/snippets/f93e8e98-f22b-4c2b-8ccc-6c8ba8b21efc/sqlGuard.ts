/**
 * LLM が作った SQL（Text-to-SQL・データ分析エージェント）を実行前に検査する
 *
 * - 1 文だけ・SELECT（または WITH … SELECT）だけを許す。INSERT / UPDATE / DELETE / DROP / ALTER / CREATE / GRANT / COPY /
 *   ATTACH / PRAGMA / SELECT … INTO などの語は、文字列・コメントの外にあれば拒否する（CTE の中の DELETE … RETURNING も）
 * - 危険な関数（pg_sleep・sleep・benchmark・load_file・pg_read_file・lo_import・dblink・xp_cmdshell など）を拒否する
 * - FROM / JOIN の後ろの表名を集め、許可した表（allowedTables）以外を拒否する。CTE の名前は許可に含める
 * - 外側の LIMIT が無ければ付け、maxRows より大きければ切り詰める
 * - 字句解析は文字列（'…' と E'…' と $$…$$）・識別子（"…" `…` […]）・コメント（-- と /* *\/）を区別する
 * - これは多重防御の 1 段。必ず読み取り専用の DB ユーザー・行レベルの権限・ステートメントのタイムアウトと組み合わせる
 */

export interface SqlGuardOptions {
  /** 参照してよい表（小文字で比較。schema.table の形も可） */
  allowedTables?: string[];
  /** 返す行の上限（LIMIT を付ける・切り詰める） */
  maxRows?: number;
  extraForbiddenFunctions?: string[];
}

export interface SqlGuardResult {
  ok: boolean;
  /** LIMIT を付けた・直した SQL（ok のときだけ） */
  sql?: string;
  errors: string[];
  tables: string[];
}

type Tok = { type: 'word' | 'ident' | 'string' | 'number' | 'punct' | 'comment' | 'space'; text: string; start: number };

export function tokenize(sql: string): Tok[] {
  const out: Tok[] = [];
  let i = 0;
  const n = sql.length;
  const push = (type: Tok['type'], end: number) => {
    out.push({ type, text: sql.slice(i, end), start: i });
    i = end;
  };
  while (i < n) {
    const c = sql[i]!;
    if (/\s/.test(c)) {
      let j = i;
      while (j < n && /\s/.test(sql[j]!)) j++;
      push('space', j);
    } else if (c === '-' && sql[i + 1] === '-') {
      const j = sql.indexOf('\n', i);
      push('comment', j < 0 ? n : j);
    } else if (c === '/' && sql[i + 1] === '*') {
      const j = sql.indexOf('*/', i + 2);
      if (j < 0) throw new SyntaxError('閉じていないコメントがあります');
      push('comment', j + 2);
    } else if (c === "'" || ((c === 'E' || c === 'e' || c === 'N' || c === 'n') && sql[i + 1] === "'")) {
      let j = c === "'" ? i + 1 : i + 2;
      for (;;) {
        if (j >= n) throw new SyntaxError('閉じていない文字列があります');
        if (sql[j] === '\\' && c !== "'") j += 2;
        else if (sql[j] === "'" && sql[j + 1] === "'") j += 2;
        else if (sql[j] === "'") break;
        else j++;
      }
      push('string', j + 1);
    } else if (c === '$') {
      const m = /^\$([A-Za-z_]\w*)?\$/.exec(sql.slice(i));
      if (m) {
        const end = sql.indexOf(m[0], i + m[0].length);
        if (end < 0) throw new SyntaxError('閉じていない $$ 文字列があります');
        push('string', end + m[0].length);
      } else push('punct', i + 1);
    } else if (c === '"' || c === '`' || c === '[') {
      const close = c === '[' ? ']' : c;
      let j = i + 1;
      while (j < n && !(sql[j] === close && sql[j + 1] !== close)) j += sql[j] === close ? 2 : 1;
      if (j >= n) throw new SyntaxError('閉じていない識別子があります');
      push('ident', j + 1);
    } else if (/[0-9]/.test(c)) {
      let j = i;
      while (j < n && /[0-9.eE]/.test(sql[j]!)) j++;
      push('number', j);
    } else if (/[A-Za-z_À-￿]/.test(c)) {
      let j = i;
      while (j < n && /[A-Za-z0-9_$À-￿]/.test(sql[j]!)) j++;
      push('word', j);
    } else push('punct', i + 1);
  }
  return out;
}

// 1 つの SELECT 文の中で書き込み・定義の変更・ファイル出力になりうる語だけ（列名と重なりやすい語は入れない）
const FORBIDDEN_WORDS = new Set(['insert', 'update', 'delete', 'merge', 'into', 'drop', 'alter', 'create', 'truncate', 'grant', 'revoke', 'attach', 'detach', 'pragma', 'copy', 'vacuum', 'outfile', 'dumpfile']);
const FORBIDDEN_FUNCS = new Set(['pg_sleep', 'sleep', 'benchmark', 'waitfor', 'load_file', 'pg_read_file', 'pg_read_binary_file', 'pg_ls_dir', 'pg_stat_file', 'lo_import', 'lo_export', 'dblink', 'dblink_exec', 'xp_cmdshell', 'sp_executesql', 'openrowset', 'opendatasource', 'utl_http', 'utl_file', 'pg_terminate_backend', 'pg_cancel_backend', 'set_config', 'current_setting', 'readfile', 'writefile', 'load_extension', 'query_to_xml', 'pg_reload_conf', 'version']);

/** WITH [RECURSIVE] a [(cols)] AS [[NOT] MATERIALIZED] (...), b AS (...) SELECT の a, b を集める */
function collectCteNames(code: Tok[]): Set<string> {
  const names = new Set<string>();
  if (code[0]?.text.toLowerCase() !== 'with') return names;
  let k = code[1]?.text.toLowerCase() === 'recursive' ? 2 : 1;
  const skipParens = () => {
    let d = 0;
    for (; k < code.length; k++) {
      if (code[k]!.text === '(') d++;
      if (code[k]!.text === ')' && --d === 0) {
        k++;
        return;
      }
    }
  };
  while (k < code.length) {
    const nameTok = code[k];
    if (!nameTok || (nameTok.type !== 'word' && nameTok.type !== 'ident')) break;
    k++;
    if (code[k]?.text === '(') skipParens();
    if (code[k]?.text.toLowerCase() !== 'as') break;
    k++;
    if (code[k]?.text.toLowerCase() === 'not') k++;
    if (code[k]?.text.toLowerCase() === 'materialized') k++;
    if (code[k]?.text !== '(') break;
    names.add(unquote(nameTok));
    skipParens();
    if (code[k]?.text !== ',') break;
    k++;
  }
  return names;
}

const unquote = (t: Tok) => (t.type === 'ident' ? t.text.slice(1, -1).replace(/""|``|\]\]/g, (m) => m[0]!) : t.text).toLowerCase();

export function guardSql(sql: string, opts: SqlGuardOptions = {}): SqlGuardResult {
  const errors: string[] = [];
  let toks: Tok[];
  try {
    toks = tokenize(sql);
  } catch (e) {
    return { ok: false, errors: [(e as Error).message], tables: [] };
  }
  const code = toks.filter((t) => t.type !== 'space' && t.type !== 'comment');
  // 末尾の ; は 1 つだけ許す
  while (code.length && code[code.length - 1]!.text === ';') code.pop();
  if (code.some((t) => t.text === ';')) errors.push('複数の文は実行できません');
  const first = code[0];
  if (!first || first.type !== 'word' || !['select', 'with'].includes(first.text.toLowerCase())) errors.push('SELECT 文だけを実行できます');
  const funcs = new Set([...FORBIDDEN_FUNCS, ...(opts.extraForbiddenFunctions ?? []).map((f) => f.toLowerCase())]);
  const cteNames = collectCteNames(code);
  const tables = new Set<string>();
  let depth = 0;
  let lastLimit: { index: number; depth: number } | null = null;
  for (let i = 0; i < code.length; i++) {
    const t = code[i]!;
    const lw = t.type === 'word' ? t.text.toLowerCase() : '';
    if (t.text === '(') depth++;
    if (t.text === ')') depth--;
    if (lw && FORBIDDEN_WORDS.has(lw)) {
      errors.push(`使えない語があります: ${t.text.toUpperCase()}`);
    }
    if ((t.type === 'word' || t.type === 'ident') && code[i + 1]?.text === '(' && funcs.has(unquote(t))) errors.push(`使えない関数があります: ${t.text}`);
    if (lw === 'from' || lw === 'join') {
      // FROM a, b / FROM a JOIN b / FROM (subquery) / FROM schema.table AS x / FROM func(...)
      let k = i + 1;
      for (;;) {
        const nt = code[k];
        if (!nt || nt.text === '(') break;
        if (nt.type !== 'word' && nt.type !== 'ident') break;
        if (nt.type === 'word' && ['select', 'lateral', 'only'].includes(nt.text.toLowerCase())) {
          k++;
          continue;
        }
        let name = unquote(nt);
        k++;
        while (code[k]?.text === '.' && code[k + 1] && (code[k + 1]!.type === 'word' || code[k + 1]!.type === 'ident')) {
          name += `.${unquote(code[k + 1]!)}`;
          k += 2;
        }
        if (code[k]?.text === '(') break; // 表関数（generate_series など）は表として扱わない
        tables.add(name);
        // 別名を飛ばす
        if (code[k]?.text.toLowerCase() === 'as') k++;
        if (code[k] && (code[k]!.type === 'word' || code[k]!.type === 'ident') && !['where', 'join', 'inner', 'left', 'right', 'full', 'cross', 'on', 'group', 'order', 'limit', 'having', 'union', 'except', 'intersect', 'window', 'natural', 'using', 'offset', 'fetch', 'for'].includes(code[k]!.text.toLowerCase())) k++;
        if (code[k]?.text === ',' && lw === 'from') {
          k++;
          continue;
        }
        break;
      }
    }
    if (lw === 'limit') lastLimit = { index: i, depth };
  }
  const realTables = [...tables].filter((t) => !cteNames.has(t) && !cteNames.has(t.split('.').pop()!));
  if (opts.allowedTables) {
    const allowed = new Set(opts.allowedTables.map((t) => t.toLowerCase()));
    for (const t of realTables) if (!allowed.has(t) && !allowed.has(t.split('.').pop()!)) errors.push(`許可されていない表です: ${t}`);
  }
  if (errors.length) return { ok: false, errors: [...new Set(errors)], tables: realTables };

  // LIMIT を付ける・切り詰める（外側の LIMIT だけを見る）
  let out = sql.trim().replace(/;\s*$/, '');
  const max = opts.maxRows;
  if (max !== undefined) {
    const outer = lastLimit && lastLimit.depth === 0 ? lastLimit : null;
    if (!outer) out = `${out}\nLIMIT ${max}`;
    else {
      const valTok = code[outer.index + 1];
      if (!valTok || valTok.type !== 'number') return { ok: false, errors: ['LIMIT の値が数値ではありません'], tables: realTables };
      if (Number(valTok.text) > max) out = out.slice(0, valTok.start) + String(max) + out.slice(valTok.start + valTok.text.length);
    }
  }
  return { ok: true, sql: out, errors: [], tables: realTables };
}
