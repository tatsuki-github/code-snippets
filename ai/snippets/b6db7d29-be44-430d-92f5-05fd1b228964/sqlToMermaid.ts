/**
 * CREATE TABLE の SQL（PostgreSQL / MySQL / SQLite の一般的な書き方）から、ER 図（Mermaid の erDiagram）とテーブル定義書（Markdown）を作る。
 * 設計書・引き継ぎ資料を、スキーマの SQL から機械的に作り直せるようにする用途。データベースには接続しない（文字列の解析だけ）。
 * 読むのは表・列・型・NOT NULL・既定値・主キー・一意制約・外部キー（列の REFERENCES、表の FOREIGN KEY、ALTER TABLE ... ADD FOREIGN KEY）と COMMENT ON。
 * ビュー・インデックス・トリガー・CHECK の中身・パーティション・方言ごとの細かい構文は読み飛ばす。実際のデータベースと一致するかは利用先で確認する。
 */
export type Column = { name: string; type: string; nullable: boolean; primaryKey: boolean; unique: boolean; default: string | null; comment: string | null };
export type ForeignKey = { columns: string[]; refTable: string; refColumns: string[]; onDelete: string | null };
export type Table = { name: string; columns: Column[]; primaryKey: string[]; uniques: string[][]; foreignKeys: ForeignKey[]; comment: string | null };
export class SchemaParseError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'SchemaParseError';
  }
}

/** コメントを除く（文字列・引用符つきの名前の中の -- や /* は残す）。 */
function stripComments(sql: string): string {
  let out = '';
  for (let i = 0; i < sql.length; i++) {
    const ch = sql[i]!, next = sql[i + 1];
    if (ch === "'" || ch === '"' || ch === '`') {
      let j = i + 1;
      while (j < sql.length && (sql[j] !== ch || sql[j + 1] === ch)) j += sql[j] === ch ? 2 : 1;
      out += sql.slice(i, j + 1);
      i = j;
    } else if (ch === '-' && next === '-') { while (i < sql.length && sql[i] !== '\n') i++; out += '\n'; }
    else if (ch === '/' && next === '*') { const end = sql.indexOf('*/', i + 2); i = end < 0 ? sql.length : end + 1; out += ' '; }
    else out += ch;
  }
  return out;
}

/** 区切り文字で分ける（かっこ・引用符の中は分けない）。 */
function splitTop(text: string, separator: string): string[] {
  const parts: string[] = [];
  let depth = 0, start = 0;
  for (let i = 0; i < text.length; i++) {
    const ch = text[i]!;
    if (ch === "'" || ch === '"' || ch === '`') { let j = i + 1; while (j < text.length && (text[j] !== ch || text[j + 1] === ch)) j += text[j] === ch ? 2 : 1; i = j; }
    else if (ch === '(') depth++;
    else if (ch === ')') depth--;
    else if (ch === separator && depth === 0) { parts.push(text.slice(start, i)); start = i + 1; }
  }
  parts.push(text.slice(start));
  return parts.map((p) => p.trim()).filter(Boolean);
}

const IDENT = '(?:"(?:[^"]|"")+"|`[^`]+`|\\[[^\\]]+\\]|[\\w$\\u0080-\\uffff]+)';
const QNAME = `${IDENT}(?:\\s*\\.\\s*${IDENT})*`;
const unquote = (s: string) => { const t = s.trim(); return /^"/.test(t) ? t.slice(1, -1).replace(/""/g, '"') : /^[`[]/.test(t) ? t.slice(1, -1) : t; };
/** スキーマ名（public. など）を除いた表名。 */
const tableName = (s: string) => unquote(splitTop(s, '.').pop()!);
const columnList = (s: string) => splitTop(s, ',').map((c) => unquote(new RegExp(`^${IDENT}`).exec(c)?.[0] ?? c));
const literal = (s: string) => s.trim().replace(/^'([\s\S]*)'$/, (_m, v: string) => v.replace(/''/g, "'"));

const FK = new RegExp(`REFERENCES\\s+(${QNAME})\\s*(?:\\(([^)]*)\\))?(?:[\\s\\S]*?ON\\s+DELETE\\s+(CASCADE|SET\\s+NULL|SET\\s+DEFAULT|RESTRICT|NO\\s+ACTION))?`, 'i');
function readFk(columns: string[], text: string, tables: Map<string, Table>): ForeignKey | null {
  const m = FK.exec(text);
  if (!m) return null;
  const refTable = tableName(m[1]!);
  // 参照先の列が省略されていたら、参照先の主キー（まだ定義されていなければ後で補う）
  return { columns, refTable, refColumns: m[2] ? columnList(m[2]) : (tables.get(refTable)?.primaryKey ?? []), onDelete: m[3]?.replace(/\s+/g, ' ').toUpperCase() ?? null };
}

function parseCreate(name: string, body: string, tables: Map<string, Table>): Table {
  const table: Table = { name, columns: [], primaryKey: [], uniques: [], foreignKeys: [], comment: null };
  for (const part of splitTop(body, ',')) {
    const constraint = part.replace(new RegExp(`^CONSTRAINT\\s+${IDENT}\\s+`, 'i'), '');
    let m: RegExpExecArray | null;
    if ((m = /^PRIMARY\s+KEY\s*\(([^)]*)\)/i.exec(constraint))) { table.primaryKey = columnList(m[1]!); continue; }
    if ((m = /^FOREIGN\s+KEY\s*\(([^)]*)\)/i.exec(constraint))) { const fk = readFk(columnList(m[1]!), constraint, tables); if (fk) table.foreignKeys.push(fk); continue; }
    if ((m = new RegExp(`^UNIQUE(?:\\s+(?:KEY|INDEX))?(?:\\s+${IDENT})?\\s*\\(([^)]*)\\)`, 'i').exec(constraint))) { table.uniques.push(columnList(m[1]!)); continue; }
    if (/^(CHECK|KEY|INDEX|FULLTEXT|SPATIAL|EXCLUDE|LIKE)\b/i.test(constraint)) continue;
    m = new RegExp(`^(${IDENT})\\s*([\\s\\S]*)$`).exec(part);
    if (!m) continue;
    const colName = unquote(m[1]!), rest = m[2]!;
    // 型は、最初の制約の語の手前まで（numeric(10, 2) や timestamp with time zone、int[] を含む）
    const typeEnd = rest.search(/\b(?:NOT\s+NULL|NULL|DEFAULT|PRIMARY\s+KEY|UNIQUE|REFERENCES|CHECK|CONSTRAINT|GENERATED|AUTO_INCREMENT|AUTOINCREMENT|COLLATE|COMMENT|ON\s+UPDATE)\b/i);
    const type = (typeEnd < 0 ? rest : rest.slice(0, typeEnd)).replace(/\s+/g, ' ').replace(/\s*\(\s*/g, '(').replace(/\s*,\s*/g, ',').replace(/\s*\)/g, ')').trim().toLowerCase();
    const tail = typeEnd < 0 ? '' : rest.slice(typeEnd);
    const pk = /\bPRIMARY\s+KEY\b/i.test(tail);
    const def = /\bDEFAULT\s+((?:'(?:[^']|'')*'|\([\s\S]*?\)|[^\s,(]+(?:\([^)]*\))?)(?:::[\w ]+?(?=\s+(?:NOT|NULL|PRIMARY|UNIQUE|REFERENCES|CHECK|COMMENT)\b|$))?)/i.exec(tail);
    const comment = /\bCOMMENT\s+'((?:[^']|'')*)'/i.exec(tail);
    table.columns.push({ name: colName, type: type || 'unknown', nullable: !pk && !/\bNOT\s+NULL\b/i.test(tail), primaryKey: pk, unique: /\bUNIQUE\b/i.test(tail), default: def ? def[1]!.trim() : null, comment: comment ? comment[1]!.replace(/''/g, "'") : null });
    if (pk) table.primaryKey = [colName];
    const fk = readFk([colName], tail, tables);
    if (fk) table.foreignKeys.push(fk);
  }
  for (const c of table.columns) if (table.primaryKey.includes(c.name)) { c.primaryKey = true; c.nullable = false; }
  for (const u of table.uniques) if (u.length === 1) { const c = table.columns.find((x) => x.name === u[0]); if (c) c.unique = true; }
  return table;
}

/** SQL から表の定義を読む。CREATE TABLE が 1 つもなければ例外。 */
export function parseSchema(sql: string): Table[] {
  const tables = new Map<string, Table>();
  for (const statement of splitTop(stripComments(sql), ';')) {
    let m: RegExpExecArray | null;
    if ((m = new RegExp(`^CREATE\\s+(?:(?:GLOBAL\\s+|LOCAL\\s+)?(?:TEMPORARY|TEMP)\\s+|UNLOGGED\\s+)?TABLE\\s+(?:IF\\s+NOT\\s+EXISTS\\s+)?(${QNAME})\\s*\\(`, 'i').exec(statement))) {
      const open = m[0].length - 1;
      let depth = 0, close = -1;
      for (let i = open; i < statement.length; i++) {
        const ch = statement[i]!;
        if (ch === "'" || ch === '"' || ch === '`') { let j = i + 1; while (j < statement.length && (statement[j] !== ch || statement[j + 1] === ch)) j += statement[j] === ch ? 2 : 1; i = j; }
        else if (ch === '(') depth++;
        else if (ch === ')' && --depth === 0) { close = i; break; }
      }
      if (close < 0) throw new SchemaParseError(`かっこが閉じていません: ${tableName(m[1]!)}`);
      const table = parseCreate(tableName(m[1]!), statement.slice(open + 1, close), tables);
      const comment = /\bCOMMENT\s*=?\s*'((?:[^']|'')*)'/i.exec(statement.slice(close + 1));
      if (comment) table.comment = comment[1]!.replace(/''/g, "'");
      if (tables.has(table.name)) throw new SchemaParseError(`表が重複しています: ${table.name}`);
      tables.set(table.name, table);
    } else if ((m = new RegExp(`^ALTER\\s+TABLE\\s+(?:ONLY\\s+)?(?:IF\\s+EXISTS\\s+)?(${QNAME})\\s+([\\s\\S]*)$`, 'i').exec(statement))) {
      const table = tables.get(tableName(m[1]!));
      if (!table) continue;
      for (const action of splitTop(m[2]!, ',')) {
        const body = action.replace(new RegExp(`^ADD\\s+(?:CONSTRAINT\\s+${IDENT}\\s+)?`, 'i'), '');
        let a: RegExpExecArray | null;
        if ((a = /^FOREIGN\s+KEY\s*\(([^)]*)\)/i.exec(body))) { const fk = readFk(columnList(a[1]!), body, tables); if (fk) table.foreignKeys.push(fk); }
        else if ((a = /^PRIMARY\s+KEY\s*\(([^)]*)\)/i.exec(body))) { table.primaryKey = columnList(a[1]!); for (const c of table.columns) if (table.primaryKey.includes(c.name)) { c.primaryKey = true; c.nullable = false; } }
        else if ((a = /^UNIQUE\s*\(([^)]*)\)/i.exec(body))) { const cols = columnList(a[1]!); table.uniques.push(cols); if (cols.length === 1) { const c = table.columns.find((x) => x.name === cols[0]); if (c) c.unique = true; } }
      }
    } else if ((m = new RegExp(`^COMMENT\\s+ON\\s+(TABLE|COLUMN)\\s+(${QNAME})\\s+IS\\s+('(?:[^']|'')*'|NULL)`, 'i').exec(statement))) {
      const names = splitTop(m[2]!, '.').map(unquote), text = /^null$/i.test(m[3]!) ? null : literal(m[3]!);
      if (m[1]!.toUpperCase() === 'TABLE') { const t = tables.get(names[names.length - 1]!); if (t) t.comment = text; }
      else { const c = tables.get(names[names.length - 2] ?? '')?.columns.find((x) => x.name === names[names.length - 1]); if (c) c.comment = text; }
    }
  }
  if (!tables.size) throw new SchemaParseError('CREATE TABLE が見つかりません');
  // 参照先の列が省略されていた外部キーを、参照先の主キーで補う（表の定義順に依存しないように最後に行う）
  for (const t of tables.values()) for (const fk of t.foreignKeys) if (!fk.refColumns.length) fk.refColumns = tables.get(fk.refTable)?.primaryKey ?? [];
  return [...tables.values()];
}

const entity = (name: string) => (/^[A-Za-z_][\w-]*$/.test(name) ? name : `"${name.replace(/["\n\r]/g, '')}"`);
const word = (s: string) => s.replace(/[^\w\u0080-￿]+/g, '_').replace(/^_+|_+$/g, '') || 'unknown';

/** Mermaid の erDiagram を作る。外部キーの列が NOT NULL なら必須（||）、NULL 可なら任意（|o）、一意なら 1 対 1 として描く。 */
export function toMermaidEr(tables: readonly Table[], options: { /** 列を出さず、表と関係だけにする。 */ compact?: boolean } = {}): string {
  const lines = ['erDiagram'];
  const names = new Set(tables.map((t) => t.name));
  for (const t of tables) {
    if (options.compact || !t.columns.length) { lines.push(`  ${entity(t.name)}`); continue; }
    lines.push(`  ${entity(t.name)} {`);
    const fkColumns = new Set(t.foreignKeys.flatMap((f) => f.columns));
    for (const c of t.columns) {
      const keys = [c.primaryKey ? 'PK' : '', fkColumns.has(c.name) ? 'FK' : '', c.unique && !c.primaryKey ? 'UK' : ''].filter(Boolean).join(', ');
      const note = [c.comment ?? '', !c.nullable && !c.primaryKey ? 'NOT NULL' : ''].filter(Boolean).join(' / ').replace(/["\n\r]/g, ' ');
      lines.push(`    ${word(c.type)} ${word(c.name)}${keys ? ` ${keys}` : ''}${note ? ` "${note}"` : ''}`);
    }
    lines.push('  }');
  }
  for (const t of tables) for (const fk of t.foreignKeys) {
    if (!names.has(fk.refTable)) continue; // 定義のない表（別スキーマなど）への参照は描かない
    const cols = fk.columns.map((n) => t.columns.find((c) => c.name === n));
    const optional = cols.some((c) => c?.nullable);
    const single = fk.columns.length === 1 && (cols[0]?.unique || (t.primaryKey.length === 1 && t.primaryKey[0] === fk.columns[0]));
    const same = t.primaryKey.length === fk.columns.length && fk.columns.every((c) => t.primaryKey.includes(c));
    lines.push(`  ${entity(fk.refTable)} ${optional ? '|o' : '||'}--${single || same ? 'o|' : 'o{'} ${entity(t.name)} : "${fk.columns.join(', ').replace(/["\n\r]/g, ' ')}"`);
  }
  return lines.join('\n');
}

const cell = (s: string) => s.replace(/\|/g, '\\|').replace(/\r?\n/g, ' ').replace(/</g, '&lt;');

/** テーブル定義書（Markdown）を作る。 */
export function toMarkdownSpec(tables: readonly Table[], options: { title?: string } = {}): string {
  const out = [`# ${options.title ?? 'テーブル定義書'}`, '', '| 表 | 説明 | 列数 |', '|---|---|---:|', ...tables.map((t) => `| ${cell(t.name)} | ${cell(t.comment ?? '')} | ${t.columns.length} |`)];
  for (const t of tables) {
    out.push('', `## ${t.name}`, '');
    if (t.comment) out.push(t.comment, '');
    out.push('| # | 列 | 型 | 必須 | キー | 既定値 | 説明 |', '|---:|---|---|:---:|---|---|---|');
    t.columns.forEach((c, i) => {
      const fk = t.foreignKeys.find((f) => f.columns.includes(c.name));
      const keys = [c.primaryKey ? 'PK' : '', c.unique && !c.primaryKey ? 'UK' : '', fk ? `FK → ${fk.refTable}${fk.refColumns.length ? `(${fk.refColumns[fk.columns.indexOf(c.name)] ?? fk.refColumns.join(', ')})` : ''}` : ''].filter(Boolean).join(', ');
      out.push(`| ${i + 1} | ${cell(c.name)} | ${cell(c.type)} | ${c.nullable ? '' : '○'} | ${cell(keys)} | ${cell(c.default ?? '')} | ${cell(c.comment ?? '')} |`);
    });
    const multi = t.uniques.filter((u) => u.length > 1);
    if (multi.length) out.push('', ...multi.map((u) => `- 一意制約: ${u.join(', ')}`));
    const deletes = t.foreignKeys.filter((f) => f.onDelete);
    if (deletes.length) out.push('', ...deletes.map((f) => `- ${f.columns.join(', ')} → ${f.refTable}: 削除時 ${f.onDelete}`));
  }
  return out.join('\n') + '\n';
}
