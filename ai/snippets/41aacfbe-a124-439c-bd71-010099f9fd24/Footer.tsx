/**
 * Footer — サイト下部のフッター（ロゴ・列リンク・SNS・著作権表示）
 *
 * 設計参考: daisyUI Footer
 * - variant="columns" はロゴと説明の右にリンク列を並べ、狭い画面では縦に積む。"center" は中央寄せで 1 行に並べる
 * - footer ランドマークの中に、列ごとの nav（aria-label = 列の見出し）を置く。SNS は aria-label 付きのアイコンリンク
 * - 著作権表示は純粋関数 copyrightText で「© 2020–2026 名前」の形に整える（開始年と同じなら 1 年だけ）
 * - 外部リンク（http で始まる）は新しいタブで開き、rel="noopener noreferrer" を付ける
 */

import { CSSProperties, ReactNode } from "react";

export interface FooterLink {
  label: string;
  href: string;
}
export interface FooterColumn {
  title: string;
  links: FooterLink[];
}
export interface FooterSocial {
  label: string;
  href: string;
  icon: ReactNode;
}

/** 「© 開始年–今年 名前」。開始年がなければ今年だけ */
export function copyrightText(
  owner: string,
  startYear?: number,
  currentYear = new Date().getFullYear(),
): string {
  const years =
    startYear && startYear < currentYear
      ? `${startYear}–${currentYear}`
      : String(currentYear);
  return `© ${years} ${owner}`;
}

const external = (href: string) =>
  /^https?:\/\//.test(href)
    ? { target: "_blank", rel: "noopener noreferrer" }
    : {};

interface FooterProps {
  variant?: "columns" | "center";
  logo?: ReactNode;
  description?: ReactNode;
  columns?: FooterColumn[];
  socials?: FooterSocial[];
  owner: string;
  startYear?: number;
  /** テストや固定表示用 */
  currentYear?: number;
  className?: string;
}

export function Footer({
  variant = "columns",
  logo,
  description,
  columns = [],
  socials = [],
  owner,
  startYear,
  currentYear,
  className = "",
}: FooterProps) {
  const copy = copyrightText(owner, startYear, currentYear);
  const socialList = socials.length > 0 && (
    <ul className="flex items-center gap-3" aria-label="SNS">
      {socials.map((s) => (
        <li key={s.href}>
          <a
            href={s.href}
            aria-label={s.label}
            {...external(s.href)}
            className="flex h-9 w-9 items-center justify-center rounded-full text-slate-500 hover:bg-slate-200 hover:text-slate-900 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-500"
          >
            <span aria-hidden="true" className="[&>svg]:h-5 [&>svg]:w-5">
              {s.icon}
            </span>
          </a>
        </li>
      ))}
    </ul>
  );

  if (variant === "center") {
    const links = columns.flatMap((c) => c.links);
    return (
      <footer
        className={[
          "flex flex-col items-center gap-5 bg-slate-100 px-6 py-10 text-center text-sm text-slate-600",
          className,
        ].join(" ")}
      >
        {logo}
        {links.length > 0 && (
          <nav aria-label="フッター">
            <ul className="flex flex-wrap justify-center gap-x-6 gap-y-2">
              {links.map((l) => (
                <li key={l.href}>
                  <a
                    href={l.href}
                    {...external(l.href)}
                    className="hover:text-slate-900 hover:underline"
                  >
                    {l.label}
                  </a>
                </li>
              ))}
            </ul>
          </nav>
        )}
        {socialList}
        <p>{copy}</p>
      </footer>
    );
  }

  return (
    <footer
      className={[
        "bg-slate-900 px-6 py-12 text-sm text-slate-400",
        className,
      ].join(" ")}
    >
      <div
        className="mx-auto grid max-w-6xl gap-10 md:grid-cols-[1.4fr_repeat(var(--footer-cols),minmax(0,1fr))]"
        style={
          { "--footer-cols": Math.max(columns.length, 1) } as CSSProperties
        }
      >
        <div className="space-y-3">
          {logo && <div className="text-white">{logo}</div>}
          {description && (
            <p className="max-w-xs leading-relaxed">{description}</p>
          )}
          {socialList}
        </div>
        {columns.map((c) => (
          <nav key={c.title} aria-label={c.title}>
            <h2 className="mb-3 text-xs font-semibold uppercase tracking-wider text-slate-200">
              {c.title}
            </h2>
            <ul className="space-y-2">
              {c.links.map((l) => (
                <li key={l.href}>
                  <a
                    href={l.href}
                    {...external(l.href)}
                    className="hover:text-white hover:underline"
                  >
                    {l.label}
                  </a>
                </li>
              ))}
            </ul>
          </nav>
        ))}
      </div>
      <div className="mx-auto mt-10 max-w-6xl border-t border-slate-800 pt-6 text-xs">
        {copy}
      </div>
    </footer>
  );
}
