export type LocaleIssue = {
  path: string;
  code: 'missing-key' | 'extra-key' | 'interpolation';
  missing?: string[];
  extra?: string[];
};

function catalog(value: unknown): Map<string, string> {
  const leaves = new Map<string, string>();
  const visit = (node: unknown, path: string, depth: number) => {
    if (depth > 64) throw new RangeError(`辞書の階層が深すぎます: ${path}`);
    if (typeof node === 'string' && depth > 0) {
      leaves.set(path, node);
      return;
    }
    if (typeof node !== 'object' || node === null || Array.isArray(node)) throw new TypeError(`文字列または辞書が必要です: ${path}`);
    for (const [key, child] of Object.entries(node)) {
      visit(child, `${path}/${key.replaceAll('~', '~0').replaceAll('/', '~1')}`, depth + 1);
    }
  };
  visit(value, '', 0);
  return leaves;
}

function interpolations(text: string, path: string): string[] {
  const tokens: string[] = [];
  const rest = text.replace(/\{\{([^{}]*)\}\}/g, (_, raw: string) => {
    const token = /^\s*(-)?\s*([\w$]+(?:\.[\w$]+)*)\s*(?:,\s*([\w-]+)\s*)?$/.exec(raw);
    if (!token) throw new SyntaxError(`未対応の補間式です: ${path}`);
    tokens.push(`${token[1] ? '-' : ''}${token[2]}${token[3] ? `,${token[3]}` : ''}`);
    return '';
  });
  if (/\{\{|\}\}/.test(rest)) throw new SyntaxError(`閉じていない補間式があります: ${path}`);
  return tokens;
}

function difference(a: string[], b: string[]): string[] {
  const available = new Map<string, number>();
  for (const token of b) available.set(token, (available.get(token) ?? 0) + 1);
  return a.filter((token) => {
    const count = available.get(token) ?? 0;
    if (count === 0) return true;
    available.set(token, count - 1);
    return false;
  }).sort();
}

/** 同じ文字列キー構成を要求する i18next の翻訳辞書を比較する。パスは JSON Pointer。 */
export function auditLocale(source: unknown, translation: unknown): LocaleIssue[] {
  const before = catalog(source);
  const after = catalog(translation);
  const issues: LocaleIssue[] = [];
  for (const [path, value] of before) {
    const translated = after.get(path);
    if (translated === undefined) {
      issues.push({ path, code: 'missing-key' });
      continue;
    }
    const from = interpolations(value, path);
    const to = interpolations(translated, path);
    const missing = difference(from, to);
    const extra = difference(to, from);
    if (missing.length > 0 || extra.length > 0) issues.push({ path, code: 'interpolation', missing, extra });
  }
  for (const path of after.keys()) {
    if (!before.has(path)) issues.push({ path, code: 'extra-key' });
  }
  return issues;
}
