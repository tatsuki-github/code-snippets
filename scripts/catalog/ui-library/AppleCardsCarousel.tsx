/**
 * AppleCardsCarousel — 縦長カードを横にスクロールして眺め、押すと全画面の詳細が開くカルーセル
 *
 * 設計参考: Aceternity UI Apple Cards Carousel
 * - 一覧はネイティブの横スクロール（scroll-snap）。前後ボタンはカード 1 枚分ずつ動かし、端では押せなくする（scrollButtons）
 * - 各カードは本物の <button>。押すと role="dialog" aria-modal の全画面詳細を開く（portal なし、fixed で重ねる）
 * - 詳細は Esc・閉じるボタン・背景のクリックで閉じ、押したカードへフォーカスを戻す。開いている間は背後のスクロールを止める
 * - 画像の上の文字はグラデーションで読みやすくする。prefers-reduced-motion ではスムーズスクロールと拡大を止める
 */

import {
  KeyboardEvent,
  ReactNode,
  useCallback,
  useEffect,
  useId,
  useRef,
  useState,
} from "react";

const cx = (...c: (string | false | null | undefined)[]) =>
  c.filter(Boolean).join(" ");

/** スクロール位置から、前・次へ動けるか（1px の誤差は許す） */
export function scrollButtons(
  scrollLeft: number,
  clientWidth: number,
  scrollWidth: number,
) {
  return {
    prev: scrollLeft > 1,
    next: scrollLeft + clientWidth < scrollWidth - 1,
  };
}

export interface AppleCardItem {
  id: string;
  category: string;
  title: string;
  /** 背景画像の URL（data URI 可） */
  src: string;
  content: ReactNode;
}

const FOCUSABLE =
  'a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';

export interface AppleCardsCarouselProps {
  items: AppleCardItem[];
  className?: string;
  "aria-label"?: string;
}

export function AppleCardsCarousel({
  items,
  className,
  "aria-label": ariaLabel = "カード一覧",
}: AppleCardsCarouselProps) {
  const scroller = useRef<HTMLUListElement>(null);
  const [can, setCan] = useState({ prev: false, next: false });
  const [openId, setOpenId] = useState<string | null>(null);
  const triggers = useRef(new Map<string, HTMLButtonElement>());
  const lastOpened = useRef<string | null>(null);
  const dialogRef = useRef<HTMLDivElement>(null);
  const closeRef = useRef<HTMLButtonElement>(null);
  const id = useId();
  const open = items.find((it) => it.id === openId) ?? null;

  const update = useCallback(() => {
    const el = scroller.current;
    if (el)
      setCan(scrollButtons(el.scrollLeft, el.clientWidth, el.scrollWidth));
  }, []);
  useEffect(() => {
    update();
    const el = scroller.current;
    if (!el) return;
    el.addEventListener("scroll", update, { passive: true });
    window.addEventListener("resize", update);
    return () => {
      el.removeEventListener("scroll", update);
      window.removeEventListener("resize", update);
    };
  }, [update, items.length]);

  useEffect(() => {
    if (openId === null) return;
    lastOpened.current = openId;
    closeRef.current?.focus();
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const onKey = (e: globalThis.KeyboardEvent) =>
      e.key === "Escape" && setOpenId(null);
    document.addEventListener("keydown", onKey);
    return () => {
      document.body.style.overflow = prev;
      document.removeEventListener("keydown", onKey);
    };
  }, [openId]);
  useEffect(() => {
    if (openId === null && lastOpened.current) {
      triggers.current.get(lastOpened.current)?.focus();
      lastOpened.current = null;
    }
  }, [openId]);

  const scrollByCard = (dir: 1 | -1) => {
    const el = scroller.current;
    if (!el) return;
    const card = el.querySelector("li");
    const step = card
      ? card.getBoundingClientRect().width + 16
      : el.clientWidth * 0.8;
    const reduced =
      window.matchMedia?.("(prefers-reduced-motion: reduce)").matches ?? false;
    if (typeof el.scrollBy === "function")
      el.scrollBy({ left: dir * step, behavior: reduced ? "auto" : "smooth" });
    else el.scrollLeft += dir * step;
  };

  const trap = (e: KeyboardEvent<HTMLDivElement>) => {
    if (e.key !== "Tab" || !dialogRef.current) return;
    const nodes = Array.from(
      dialogRef.current.querySelectorAll<HTMLElement>(FOCUSABLE),
    );
    if (!nodes.length) return;
    const i = nodes.indexOf(document.activeElement as HTMLElement);
    const last = nodes.length - 1;
    if (e.shiftKey && i <= 0) {
      e.preventDefault();
      nodes[last].focus();
    } else if (!e.shiftKey && (i === last || i < 0)) {
      e.preventDefault();
      nodes[0].focus();
    }
  };

  const navBtn =
    "flex h-10 w-10 items-center justify-center rounded-full bg-slate-100 text-slate-700 transition hover:bg-slate-200 focus:outline-none focus-visible:ring-2 focus-visible:ring-sky-500 disabled:cursor-not-allowed disabled:opacity-40";

  return (
    <section
      aria-roledescription="カルーセル"
      aria-label={ariaLabel}
      className={cx("relative", className)}
    >
      <style>{`@keyframes acc-in{from{opacity:0;transform:scale(.96) translateY(12px)}to{opacity:1;transform:none}}@media (prefers-reduced-motion: reduce){[data-acc-anim]{animation:none!important}}`}</style>
      <ul
        ref={scroller}
        className="flex list-none snap-x snap-mandatory gap-4 overflow-x-auto scroll-smooth p-0 pb-4 motion-reduce:scroll-auto [scrollbar-width:none]"
      >
        {items.map((it, i) => (
          <li
            key={it.id}
            className="shrink-0 snap-start"
            aria-roledescription="スライド"
            aria-label={`${i + 1} / ${items.length}`}
          >
            <button
              type="button"
              aria-haspopup="dialog"
              ref={(el) => {
                if (el) triggers.current.set(it.id, el);
                else triggers.current.delete(it.id);
              }}
              onClick={() => setOpenId(it.id)}
              className="group relative flex h-96 w-60 flex-col items-start justify-start overflow-hidden rounded-3xl bg-slate-200 p-6 text-left focus:outline-none focus-visible:ring-2 focus-visible:ring-sky-500 focus-visible:ring-offset-2 md:h-[28rem] md:w-72"
            >
              <img
                src={it.src}
                alt=""
                className="absolute inset-0 h-full w-full object-cover transition-transform duration-500 group-hover:scale-105 motion-reduce:transition-none"
                draggable={false}
              />
              <span
                aria-hidden="true"
                className="absolute inset-x-0 top-0 h-1/2 bg-gradient-to-b from-black/60 to-transparent"
              />
              <span className="relative text-sm font-medium text-white/90">
                {it.category}
              </span>
              <span className="relative mt-2 text-xl font-bold leading-snug text-white">
                {it.title}
              </span>
            </button>
          </li>
        ))}
      </ul>
      <div className="mt-2 flex justify-end gap-2">
        <button
          type="button"
          aria-label="前のカード"
          disabled={!can.prev}
          onClick={() => scrollByCard(-1)}
          className={navBtn}
        >
          <svg
            aria-hidden="true"
            viewBox="0 0 24 24"
            width="18"
            height="18"
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
            strokeLinecap="round"
            strokeLinejoin="round"
          >
            <path d="M15 6l-6 6 6 6" />
          </svg>
        </button>
        <button
          type="button"
          aria-label="次のカード"
          disabled={!can.next}
          onClick={() => scrollByCard(1)}
          className={navBtn}
        >
          <svg
            aria-hidden="true"
            viewBox="0 0 24 24"
            width="18"
            height="18"
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
            strokeLinecap="round"
            strokeLinejoin="round"
          >
            <path d="M9 6l6 6-6 6" />
          </svg>
        </button>
      </div>
      {open && (
        <div
          className="fixed inset-0 z-50 overflow-y-auto bg-black/60 backdrop-blur-sm"
          onMouseDown={(e) => {
            if (e.target === e.currentTarget) setOpenId(null);
          }}
        >
          <div
            ref={dialogRef}
            role="dialog"
            aria-modal="true"
            aria-labelledby={`${id}-title`}
            data-acc-anim=""
            onKeyDown={trap}
            className="relative mx-auto my-10 max-w-3xl rounded-3xl bg-white p-6 shadow-2xl md:p-10"
            style={{ animation: "acc-in .3s ease-out" }}
          >
            <button
              ref={closeRef}
              type="button"
              aria-label="閉じる"
              onClick={() => setOpenId(null)}
              className="absolute right-5 top-5 flex h-9 w-9 items-center justify-center rounded-full bg-slate-900 text-white focus:outline-none focus-visible:ring-2 focus-visible:ring-sky-500 focus-visible:ring-offset-2"
            >
              <svg
                aria-hidden="true"
                viewBox="0 0 24 24"
                width="16"
                height="16"
                fill="none"
                stroke="currentColor"
                strokeWidth="2.5"
                strokeLinecap="round"
              >
                <path d="M6 6l12 12M18 6L6 18" />
              </svg>
            </button>
            <p className="text-sm font-medium text-slate-500">
              {open.category}
            </p>
            <h2
              id={`${id}-title`}
              className="mt-2 pr-10 text-2xl font-bold text-slate-900 md:text-4xl"
            >
              {open.title}
            </h2>
            <div className="mt-6 text-base leading-relaxed text-slate-700">
              {open.content}
            </div>
          </div>
        </div>
      )}
    </section>
  );
}
