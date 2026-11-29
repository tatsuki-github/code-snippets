// 通知・メール文面のテンプレート: {{name}} の差し込み、入れ子の値（{{user.name}}）、既定値（{{name|お客様}}）、
// 未指定の変数の検出、HTML メールでの自動エスケープ、言語の選択（ja-JP → ja → 既定の言語）と複数形の簡易対応。自己完結。

export class TemplateError extends Error {}

export type Vars = Readonly<Record<string, unknown>>;

const PLACEHOLDER = /\{\{\s*([A-Za-z_][\w.]*)\s*(?:\|([^}]*))?\}\}/g;

const HTML_ESC: Record<string, string> = {
  "&": "&amp;",
  "<": "&lt;",
  ">": "&gt;",
  '"': "&quot;",
  "'": "&#39;",
};
export function escapeHtml(s: string): string {
  return s.replace(/[&<>"']/g, (c) => HTML_ESC[c]!);
}

function lookup(vars: Vars, path: string): unknown {
  let cur: unknown = vars;
  for (const key of path.split(".")) {
    if (
      cur === null ||
      typeof cur !== "object" ||
      !Object.hasOwn(cur as object, key)
    )
      return undefined;
    cur = (cur as Record<string, unknown>)[key];
  }
  return cur;
}

export interface RenderOptions {
  /** HTML メール用: 差し込む値を HTML エスケープする（テンプレート自身の HTML はそのまま） */
  html?: boolean;
  /** 未指定の変数があったら例外にする（既定 true）。false なら空文字にする */
  strict?: boolean;
}

/** 使われている変数の一覧（重複なし・出現順） */
export function templateVariables(template: string): string[] {
  const seen = new Set<string>();
  for (const m of template.matchAll(PLACEHOLDER)) seen.add(m[1]!);
  return [...seen];
}

/** 既定値を持たない変数のうち、vars に無いもの */
export function missingVariables(template: string, vars: Vars): string[] {
  const out = new Set<string>();
  for (const m of template.matchAll(PLACEHOLDER)) {
    if (m[2] === undefined && (lookup(vars, m[1]!) ?? undefined) === undefined)
      out.add(m[1]!);
  }
  return [...out];
}

export function render(
  template: string,
  vars: Vars,
  opts: RenderOptions = {},
): string {
  const strict = opts.strict ?? true;
  return template.replace(
    PLACEHOLDER,
    (_all, name: string, fallback: string | undefined) => {
      const v = lookup(vars, name);
      if (v === undefined || v === null) {
        if (fallback !== undefined)
          return opts.html ? escapeHtml(fallback.trim()) : fallback.trim();
        if (strict)
          throw new TemplateError(`変数が指定されていません: ${name}`);
        return "";
      }
      const s = v instanceof Date ? v.toISOString() : String(v);
      return opts.html ? escapeHtml(s) : s;
    },
  );
}

export type Catalog = Readonly<
  Record<string, Readonly<Record<string, string>>>
>;

/** 言語の選択: 要求（ja-JP）→ 言語だけ（ja）→ 既定の言語 の順で、キーがある最初のものを返す */
export function pickMessage(
  catalog: Catalog,
  key: string,
  locale: string,
  defaultLocale = "en",
): { locale: string; template: string } {
  const candidates = [locale, locale.split("-")[0]!, defaultLocale];
  for (const l of candidates) {
    const t = catalog[l]?.[key];
    if (t !== undefined) return { locale: l, template: t };
  }
  throw new TemplateError(
    `メッセージがありません: ${key}（${candidates.join(" → ")}）`,
  );
}

/** 複数形の簡易対応: テンプレートの {{count|...}} とは別に、キー_one / キー_other を数で選ぶ（日本語のように区別しない言語は _other のみでよい） */
export function pickPlural(
  catalog: Catalog,
  key: string,
  count: number,
  locale: string,
  defaultLocale = "en",
): { locale: string; template: string } {
  const suffixes = count === 1 ? ["one", "other"] : ["other"];
  // 言語を優先して選ぶ（ja に _one が無ければ、en の _one ではなく ja の _other を使う）
  for (const l of [locale, locale.split("-")[0]!, defaultLocale]) {
    for (const suf of suffixes) {
      const t = catalog[l]?.[`${key}_${suf}`];
      if (t !== undefined) return { locale: l, template: t };
    }
  }
  throw new TemplateError(`メッセージがありません: ${key}（数 ${count}）`);
}

/** 言語を選んで差し込むまでを 1 回で */
export function translate(
  catalog: Catalog,
  key: string,
  vars: Vars,
  locale: string,
  opts: RenderOptions & { defaultLocale?: string } = {},
): string {
  const picked = pickMessage(catalog, key, locale, opts.defaultLocale ?? "en");
  return render(picked.template, vars, opts);
}
