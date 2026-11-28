/**
 * TweetCard — 渡したデータで SNS の投稿（ツイート風）を表示するカード。取得はしない
 *
 * 設計参考: Magic UI Tweet Card, Magic UI Client Tweet Card
 * - 投稿の取得・埋め込みスクリプトは使わず、名前・ハンドル・アイコン・認証印・本文・画像・日時を props で受け取って描く
 * - 本文は純粋関数 parseTweetText でテキスト・URL・#ハッシュタグ・@メンションに分け、http(s) の URL だけをリンクにする
 * - 外部リンクは rel="noopener noreferrer" 付きの新しいタブ。ハッシュタグ・メンションのリンク先は関数で差し替えられる
 * - 日時は <time dateTime> で機械可読にし、formatTweetDate で日本語の表記にする。認証印は「認証済み」と読み上げる
 */

import { HTMLAttributes, ReactNode } from "react";

const cx = (...c: (string | false | null | undefined)[]) =>
  c.filter(Boolean).join(" ");

export type TweetToken = {
  type: "text" | "url" | "hashtag" | "mention";
  value: string;
};

const TOKEN =
  /(https?:\/\/[^\s<>"'）」、。]+)|(^|[^\p{L}\p{N}_&/])#([\p{L}\p{N}_]+)|(^|[^\p{L}\p{N}_&/.])@([A-Za-z0-9_]{1,15})/gu;

/** 本文をテキスト・URL・ハッシュタグ（# 抜き）・メンション（@ 抜き）に分ける */
export function parseTweetText(text: string): TweetToken[] {
  const out: TweetToken[] = [];
  const push = (type: TweetToken["type"], value: string) => {
    if (!value) return;
    const last = out[out.length - 1];
    if (type === "text" && last?.type === "text") last.value += value;
    else out.push({ type, value });
  };
  let idx = 0;
  for (const m of text.matchAll(TOKEN)) {
    const start = m.index ?? 0;
    push("text", text.slice(idx, start));
    if (m[1]) {
      // 文末の句読点・閉じ括弧は URL に含めない
      const url = m[1].replace(/[.,!?)\]]+$/, "");
      push("url", url);
      push("text", m[1].slice(url.length));
    } else if (m[3] !== undefined) {
      push("text", m[2]);
      push("hashtag", m[3]);
    } else if (m[5] !== undefined) {
      push("text", m[4]);
      push("mention", m[5]);
    }
    idx = start + m[0].length;
  }
  push("text", text.slice(idx));
  return out;
}

/** URL を表示用に短くする（https:// と末尾の / を外し、長ければ省略） */
export function displayUrl(url: string, max = 30): string {
  const s = url.replace(/^https?:\/\/(www\.)?/, "").replace(/\/$/, "");
  return s.length > max ? `${s.slice(0, max - 1)}…` : s;
}

/** 日時を「2026年11月28日 14:05」の形に。不正な値は空文字 */
export function formatTweetDate(
  date: Date | string | number,
  locale = "ja-JP",
  timeZone?: string,
): string {
  const d = date instanceof Date ? date : new Date(date);
  if (Number.isNaN(d.getTime())) return "";
  return new Intl.DateTimeFormat(locale, {
    year: "numeric",
    month: "long",
    day: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    timeZone,
  }).format(d);
}

export interface TweetData {
  author: { name: string; handle: string; avatar?: string; verified?: boolean };
  text: string;
  createdAt: Date | string | number;
  media?: { src: string; alt: string }[];
  /** 投稿そのものの URL（あれば日時がリンクになる） */
  url?: string;
  stats?: { replies?: number; reposts?: number; likes?: number };
}

export interface TweetCardProps extends HTMLAttributes<HTMLElement> {
  tweet: TweetData;
  hashtagHref?: (tag: string) => string | undefined;
  mentionHref?: (handle: string) => string | undefined;
  timeZone?: string;
}

const Verified = () => (
  <svg
    role="img"
    aria-label="認証済み"
    viewBox="0 0 24 24"
    width="16"
    height="16"
    className="shrink-0 text-sky-500"
  >
    <path
      fill="currentColor"
      d="M12 2l2.4 1.8 3-.2.9 2.9 2.5 1.7-1 2.8 1 2.8-2.5 1.7-.9 2.9-3-.2L12 22l-2.4-1.8-3 .2-.9-2.9-2.5-1.7 1-2.8-1-2.8 2.5-1.7.9-2.9 3 .2z"
    />
    <path
      d="M8 12.2l2.6 2.6L16.2 9"
      fill="none"
      stroke="#fff"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
    />
  </svg>
);

const safeHref = (href: string | undefined) =>
  href && /^(https?:\/\/|\/|#)/.test(href) ? href : undefined;

export function TweetCard({
  tweet,
  hashtagHref,
  mentionHref,
  timeZone,
  className,
  ...rest
}: TweetCardProps) {
  const { author } = tweet;
  const date =
    tweet.createdAt instanceof Date
      ? tweet.createdAt
      : new Date(tweet.createdAt);
  const valid = !Number.isNaN(date.getTime());
  const link =
    "text-sky-600 hover:underline focus:outline-none focus-visible:ring-2 focus-visible:ring-sky-500 rounded-sm";
  const body: ReactNode[] = parseTweetText(tweet.text).map((t, i) => {
    if (t.type === "url")
      return (
        <a
          key={i}
          href={t.value}
          target="_blank"
          rel="noopener noreferrer"
          className={link}
        >
          {displayUrl(t.value)}
        </a>
      );
    if (t.type === "hashtag" || t.type === "mention") {
      const label = `${t.type === "hashtag" ? "#" : "@"}${t.value}`;
      const href = safeHref(
        t.type === "hashtag" ? hashtagHref?.(t.value) : mentionHref?.(t.value),
      );
      return href ? (
        <a key={i} href={href} className={link}>
          {label}
        </a>
      ) : (
        <span key={i} className="text-sky-600">
          {label}
        </span>
      );
    }
    return <span key={i}>{t.value}</span>;
  });
  const media = tweet.media ?? [];
  const n = (v?: number) =>
    typeof v === "number" ? v.toLocaleString("ja-JP") : null;

  return (
    <article
      aria-label={`${author.name} さんの投稿`}
      className={cx(
        "w-full max-w-md rounded-2xl border border-slate-200 bg-white p-4 text-slate-900 shadow-sm",
        className,
      )}
      {...rest}
    >
      <header className="flex items-center gap-3">
        {author.avatar ? (
          <img
            src={author.avatar}
            alt=""
            className="h-11 w-11 shrink-0 rounded-full object-cover"
          />
        ) : (
          <span
            aria-hidden="true"
            className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-slate-200 font-bold text-slate-600"
          >
            {author.name.slice(0, 1)}
          </span>
        )}
        <div className="min-w-0">
          <p className="flex items-center gap-1 font-bold leading-tight">
            <span className="truncate">{author.name}</span>
            {author.verified && <Verified />}
          </p>
          <p className="truncate text-sm text-slate-500">@{author.handle}</p>
        </div>
      </header>
      <p className="mt-3 whitespace-pre-wrap break-words text-[15px] leading-relaxed">
        {body}
      </p>
      {media.length > 0 && (
        <div
          className={cx(
            "mt-3 grid gap-0.5 overflow-hidden rounded-xl border border-slate-200",
            media.length > 1 && "grid-cols-2",
          )}
        >
          {media.slice(0, 4).map((m, i) => (
            <img
              key={`${m.src}-${i}`}
              src={m.src}
              alt={m.alt}
              className={cx(
                "w-full object-cover",
                media.length > 1 ? "aspect-square" : "aspect-video",
              )}
            />
          ))}
        </div>
      )}
      <footer className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-1 text-sm text-slate-500">
        {valid &&
          (tweet.url ? (
            <a
              href={tweet.url}
              target="_blank"
              rel="noopener noreferrer"
              className="hover:underline focus:outline-none focus-visible:ring-2 focus-visible:ring-sky-500"
            >
              <time dateTime={date.toISOString()}>
                {formatTweetDate(date, "ja-JP", timeZone)}
              </time>
            </a>
          ) : (
            <time dateTime={date.toISOString()}>
              {formatTweetDate(date, "ja-JP", timeZone)}
            </time>
          ))}
        {tweet.stats && (
          <span className="flex gap-3">
            {n(tweet.stats.replies) !== null && (
              <span>返信 {n(tweet.stats.replies)}</span>
            )}
            {n(tweet.stats.reposts) !== null && (
              <span>リポスト {n(tweet.stats.reposts)}</span>
            )}
            {n(tweet.stats.likes) !== null && (
              <span>いいね {n(tweet.stats.likes)}</span>
            )}
          </span>
        )}
      </footer>
    </article>
  );
}
