/**
 * ContainerScroll — スクロールすると傾いた画面が起き上がる／ノート PC の画面から画像がせり出す演出
 *
 * 設計参考: Aceternity Container Scroll Animation, Aceternity Macbook Scroll
 * - 要素が画面下から上へ通過する割合を純粋関数 enterProgress(top, height, viewport) で 0〜1 にする
 * - 角度・拡大・移動は lerp / range で割合から計算（ContainerScroll は containerScrollTransform にまとめる）
 * - scroll は passive リスナー＋rAF で読み、scrollContainer を渡すとその要素の中のスクロールを見る
 * - 中身は普通の DOM なので読み上げ・操作はそのまま。prefers-reduced-motion では最初から完成形で止める
 */

import { ReactNode, useEffect, useRef, useState } from "react";

type ScrollRoot = { current: HTMLElement | null };

/** 要素の上端が画面の start 位置（割合）から end 位置まで進む間の割合 0〜1 */
export function enterProgress(
  top: number,
  _height: number,
  viewport: number,
  start = 1,
  end = 0.15,
): number {
  const span = viewport * (start - end);
  if (!(span > 0)) return 1;
  return Math.min(1, Math.max(0, (viewport * start - top) / span));
}

export const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
/** p が [from, to] の中でどこにいるか（0〜1） */
export const range = (p: number, from: number, to: number) =>
  to === from
    ? p >= to
      ? 1
      : 0
    : Math.min(1, Math.max(0, (p - from) / (to - from)));

/** ContainerScroll の見た目 */
export function containerScrollTransform(p: number) {
  return {
    rotateX: Math.round(lerp(22, 0, p) * 100) / 100 || 0,
    scale: Math.round(lerp(0.92, 1, p) * 1000) / 1000,
    titleY: Math.round(lerp(0, -40, p) * 10) / 10 || 0,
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

/** 要素のスクロール進み具合 */
function useEnterProgress(
  ref: { current: HTMLElement | null },
  root: ScrollRoot | undefined,
  start: number,
  end: number,
) {
  const [p, setP] = useState(0);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const box = root?.current ?? null;
    const src: HTMLElement | Window = box ?? window;
    let raf = 0;
    const read = () => {
      raf = 0;
      const r = el.getBoundingClientRect();
      const top = box ? r.top - box.getBoundingClientRect().top : r.top;
      const vh = box ? box.clientHeight : window.innerHeight;
      setP(enterProgress(top, r.height, vh, start, end));
    };
    const onScroll = () => {
      if (!raf) raf = requestAnimationFrame(read);
    };
    read();
    src.addEventListener("scroll", onScroll, { passive: true });
    window.addEventListener("resize", onScroll, { passive: true });
    return () => {
      src.removeEventListener("scroll", onScroll);
      window.removeEventListener("resize", onScroll);
      if (raf) cancelAnimationFrame(raf);
    };
  }, [ref, root, start, end]);
  return p;
}

interface ContainerScrollProps {
  title?: ReactNode;
  children: ReactNode;
  scrollContainer?: ScrollRoot;
  className?: string;
}

export function ContainerScroll({
  title,
  children,
  scrollContainer,
  className = "",
}: ContainerScrollProps) {
  const reduced = useReducedMotion();
  const ref = useRef<HTMLDivElement>(null);
  const raw = useEnterProgress(ref, scrollContainer, 1, 0.15);
  const p = reduced ? 1 : raw;
  const t = containerScrollTransform(p);
  return (
    <section
      className={["px-4 py-10", className].join(" ")}
      style={{ perspective: 1000 }}
    >
      {title && (
        <div
          className="mx-auto mb-8 max-w-3xl text-center"
          style={{ transform: `translateY(${t.titleY}px)` }}
        >
          {title}
        </div>
      )}
      <div
        ref={ref}
        data-progress={Math.round(p * 100)}
        className="mx-auto w-full max-w-4xl rounded-[2rem] border-4 border-slate-700 bg-slate-800 p-2 shadow-[0_30px_60px_-15px_rgba(0,0,0,0.5)] md:p-4"
        style={{
          transform: `rotateX(${t.rotateX}deg) scale(${t.scale})`,
          transformOrigin: "center top",
        }}
      >
        <div className="h-full w-full overflow-hidden rounded-2xl bg-white">
          {children}
        </div>
      </div>
    </section>
  );
}

interface MacbookScrollProps {
  title?: ReactNode;
  /** 画面からせり出す画像 URL か要素 */
  src?: string;
  alt?: string;
  children?: ReactNode;
  scrollContainer?: ScrollRoot;
  className?: string;
}

export function MacbookScroll({
  title,
  src,
  alt = "",
  children,
  scrollContainer,
  className = "",
}: MacbookScrollProps) {
  const reduced = useReducedMotion();
  const ref = useRef<HTMLDivElement>(null);
  const raw = useEnterProgress(ref, scrollContainer, 0.9, -0.2);
  const p = reduced ? 0.35 : raw;
  const open = range(p, 0, 0.35); // ふたが開く
  const lift = range(p, 0.35, 1); // 画像がせり出す
  const lid = lerp(-75, 0, open);
  const img = src ? (
    <img src={src} alt={alt} className="h-full w-full object-cover" />
  ) : (
    children
  );

  return (
    <section
      ref={ref}
      className={["flex flex-col items-center px-4 py-12", className].join(" ")}
    >
      {title && (
        <div
          className="mb-10 max-w-xl text-center"
          style={{ opacity: lerp(1, 0.2, lift) }}
        >
          {title}
        </div>
      )}
      <div
        className="relative w-[22rem] max-w-full sm:w-[30rem]"
        style={{ perspective: 900 }}
      >
        {/* ふた（画面） */}
        <div
          className="relative z-10 aspect-[16/10] w-full rounded-t-2xl border-[6px] border-b-0 border-slate-800 bg-slate-900 p-1.5"
          style={{
            transform: `rotateX(${lid}deg)`,
            transformOrigin: "bottom center",
          }}
        >
          <div
            className="relative h-full w-full rounded-md bg-black"
            style={{ overflow: lift > 0 ? "visible" : "hidden" }}
          >
            <div
              className="absolute inset-0 overflow-hidden rounded-md"
              style={{
                transform: `translateY(${lerp(0, -55, lift)}%) scale(${lerp(1, 1.35, lift)})`,
                boxShadow:
                  lift > 0
                    ? `0 ${20 * lift}px ${40 * lift}px rgba(0,0,0,${0.4 * lift})`
                    : undefined,
              }}
            >
              {img}
            </div>
          </div>
        </div>
        {/* 本体（装飾） */}
        <div
          aria-hidden="true"
          className="relative mx-[-6%] h-4 rounded-b-xl bg-gradient-to-b from-slate-300 to-slate-400"
        >
          <span className="absolute left-1/2 top-0 h-1.5 w-20 -translate-x-1/2 rounded-b-md bg-slate-500/60" />
        </div>
      </div>
    </section>
  );
}
