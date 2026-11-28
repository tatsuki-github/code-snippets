/**
 * AnimatedTooltip — 重ねて並べたアバターにホバーすると、傾きながら名前が出る／カーソルに付いてくるカード型ツールチップ
 *
 * 設計参考: Aceternity Animated Tooltip, Aceternity Tooltip Card
 * - AnimatedTooltip: アバター内のカーソルの横位置から傾き角と横ずれを tiltFromOffset で求める（中心で 0）
 * - TooltipCard: カーソルの位置に付いてくるカード。画面からはみ出さないよう clampToViewport で押し戻す
 * - どちらもフォーカスでも出し、Esc で閉じる。トリガーは aria-describedby で role="tooltip" と結ぶ
 * - prefers-reduced-motion では傾き・はね上がりを付けない
 */

import {
  MouseEvent,
  ReactNode,
  useEffect,
  useId,
  useRef,
  useState,
} from "react";

/** アバター幅 width の中のカーソル位置 offsetX(px) から、傾き(deg)と横ずれ(px) */
export function tiltFromOffset(
  offsetX: number,
  width: number,
  maxDeg = 15,
  maxShift = 18,
) {
  if (!(width > 0)) return { rotate: 0, shift: 0 };
  const n = Math.max(-1, Math.min(1, (offsetX - width / 2) / (width / 2)));
  return {
    rotate: Math.round(n * maxDeg * 10) / 10 || 0,
    shift: Math.round(n * maxShift * 10) / 10 || 0,
  };
}

/** 左上 (x, y) に w×h の箱を置いたとき、画面 vw×vh の余白 margin 内へ押し戻した位置 */
export function clampToViewport(
  x: number,
  y: number,
  w: number,
  h: number,
  vw: number,
  vh: number,
  margin = 8,
) {
  return {
    x: Math.max(margin, Math.min(x, vw - w - margin)),
    y: Math.max(margin, Math.min(y, vh - h - margin)),
  };
}

function useReducedMotion() {
  const [reduced, setReduced] = useState(false);
  useEffect(() => {
    if (
      typeof window === "undefined" ||
      typeof window.matchMedia !== "function"
    )
      return;
    const mq = window.matchMedia("(prefers-reduced-motion: reduce)");
    const update = () => setReduced(!!mq.matches);
    update();
    mq.addEventListener?.("change", update);
    return () => mq.removeEventListener?.("change", update);
  }, []);
  return reduced;
}

export interface TooltipPerson {
  id: string;
  name: string;
  role?: string;
  /** 画像 URL か任意の要素 */
  avatar: ReactNode | string;
  href?: string;
}

interface AnimatedTooltipProps {
  people: TooltipPerson[];
  size?: number;
  "aria-label"?: string;
  className?: string;
}

export function AnimatedTooltip({
  people,
  size = 48,
  "aria-label": ariaLabel = "メンバー",
  className = "",
}: AnimatedTooltipProps) {
  const reduced = useReducedMotion();
  const baseId = useId();
  const [active, setActive] = useState<string | null>(null);
  const [tilt, setTilt] = useState({ rotate: 0, shift: 0 });

  const triggerProps = (p: TooltipPerson, open: boolean, tipId: string) => ({
    "aria-label": p.name,
    "aria-describedby": open && p.role ? tipId : undefined,
    onMouseEnter: () => setActive(p.id),
    onMouseLeave: () => setActive(null),
    onFocus: () => setActive(p.id),
    onBlur: () => setActive(null),
    onMouseMove: (e: MouseEvent<HTMLElement>) => {
      const r = e.currentTarget.getBoundingClientRect();
      setTilt(tiltFromOffset(e.clientX - r.left, r.width));
    },
    className:
      "block overflow-hidden rounded-full border-2 border-white bg-slate-200 transition-transform duration-200 hover:z-30 hover:scale-105 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-500 motion-reduce:transition-none",
    style: { width: size, height: size },
  });

  return (
    <>
      <style>{`@keyframes atip-pop{from{opacity:0;margin-top:12px;scale:.7}to{opacity:1;margin-top:0;scale:1}}`}</style>
      <ul
        aria-label={ariaLabel}
        className={["flex items-center", className].join(" ")}
        onKeyDown={(e) => e.key === "Escape" && setActive(null)}
      >
        {people.map((p, i) => {
          const open = active === p.id;
          const tipId = `${baseId}-${i}`;
          const img =
            typeof p.avatar === "string" ? (
              <img
                src={p.avatar}
                alt=""
                className="h-full w-full object-cover"
              />
            ) : (
              p.avatar
            );
          return (
            <li
              key={p.id}
              className="relative -mr-3 last:mr-0"
              style={{ zIndex: open ? 30 : people.length - i }}
            >
              {open && (
                <span
                  id={tipId}
                  role="tooltip"
                  className="pointer-events-none absolute -top-16 left-1/2 z-40 flex flex-col items-center whitespace-nowrap rounded-md bg-slate-900 px-3 py-1.5 text-center shadow-xl"
                  style={{
                    transform: `translateX(calc(-50% + ${reduced ? 0 : tilt.shift}px)) rotate(${reduced ? 0 : tilt.rotate}deg)`,
                    animation: reduced
                      ? undefined
                      : "atip-pop 260ms cubic-bezier(.3,1.6,.5,1)",
                  }}
                >
                  <span
                    aria-hidden="true"
                    className="absolute inset-x-6 -bottom-px h-px bg-gradient-to-r from-transparent via-sky-400 to-transparent"
                  />
                  <span className="text-sm font-bold text-white">{p.name}</span>
                  {p.role && (
                    <span className="text-xs text-slate-300">{p.role}</span>
                  )}
                </span>
              )}
              {p.href ? (
                <a href={p.href} {...triggerProps(p, open, tipId)}>
                  {img}
                </a>
              ) : (
                <button type="button" {...triggerProps(p, open, tipId)}>
                  {img}
                </button>
              )}
            </li>
          );
        })}
      </ul>
    </>
  );
}

interface TooltipCardProps {
  /** カードの中身 */
  content: ReactNode;
  /** トリガーにする文字・要素 */
  children: ReactNode;
  width?: number;
  className?: string;
}

export function TooltipCard({
  content,
  children,
  width = 240,
  className = "",
}: TooltipCardProps) {
  const reduced = useReducedMotion();
  const id = useId();
  const triggerRef = useRef<HTMLSpanElement>(null);
  const cardRef = useRef<HTMLSpanElement>(null);
  const [open, setOpen] = useState(false);
  const [pos, setPos] = useState({ x: 0, y: 0 });

  const placeAt = (clientX: number, clientY: number) => {
    const h = cardRef.current?.offsetHeight ?? 120;
    const p = clampToViewport(
      clientX + 14,
      clientY + 18,
      width,
      h,
      window.innerWidth,
      window.innerHeight,
    );
    setPos(p);
  };

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [open]);

  return (
    <span
      ref={triggerRef}
      tabIndex={0}
      aria-describedby={open ? id : undefined}
      className={[
        "cursor-help underline decoration-dotted underline-offset-4 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-500",
        className,
      ].join(" ")}
      onMouseEnter={(e) => {
        placeAt(e.clientX, e.clientY);
        setOpen(true);
      }}
      onMouseMove={(e) => placeAt(e.clientX, e.clientY)}
      onMouseLeave={() => setOpen(false)}
      onFocus={() => {
        const r = triggerRef.current?.getBoundingClientRect();
        if (r) placeAt(r.left, r.bottom - 10);
        setOpen(true);
      }}
      onBlur={() => setOpen(false)}
    >
      {children}
      {open && (
        <span
          ref={cardRef}
          id={id}
          role="tooltip"
          className="pointer-events-none fixed block left-0 top-0 z-[70] rounded-xl border border-slate-200 bg-white p-3 text-left text-sm text-slate-700 no-underline shadow-xl"
          style={{
            width,
            transform: `translate(${pos.x}px, ${pos.y}px)`,
            transition: reduced ? undefined : "transform 60ms linear",
          }}
        >
          {content}
        </span>
      )}
    </span>
  );
}
