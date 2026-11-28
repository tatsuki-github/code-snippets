/**
 * Transition / Collapse — 表示・非表示を切り替えるときに、入り（enter）と出（leave）のアニメーションを付ける
 *
 * 設計参考: Headless UI Transition, Material UI Fade・Grow・Slide・Zoom・Collapse, Mantine Transition・Collapse
 * - mounted が true になると「出の状態」で描画 → 次のフレームで「入りの状態」へ CSS transition する。false で逆を流し、終わったら外す
 * - プリセット（fade / scale / slide-up / slide-down / slide-left / slide-right / pop）か、独自の { in, out } スタイル、
 *   または Headless UI 式のクラス（enter / enterFrom / enterTo / leave / leaveFrom / leaveTo）を指定できる
 * - onEnter / onEntered / onExit / onExited で前後の処理を挟める。keepMounted で外さず display: none にする
 * - prefers-reduced-motion: reduce では時間を 0 にして即座に切り替える（コールバックは同じ順で呼ぶ）
 * - Collapse は中身の高さを測って 0 ⇔ 実際の高さを動かし、開き終わったら height: auto に戻す（中身が増えても切れない）
 */

import {
  cloneElement,
  CSSProperties,
  HTMLAttributes,
  isValidElement,
  ReactElement,
  ReactNode,
  useEffect,
  useRef,
  useState,
} from "react";

export type TransitionStatus =
  "exited" | "pre-enter" | "entering" | "entered" | "pre-exit" | "exiting";
export type TransitionPreset =
  | "fade"
  | "scale"
  | "slide-up"
  | "slide-down"
  | "slide-left"
  | "slide-right"
  | "pop";

export interface TransitionStyles {
  in: CSSProperties;
  out: CSSProperties;
  transitionProperty?: string;
  timingFunction?: string;
}

export interface TransitionClassNames {
  enter?: string;
  enterFrom?: string;
  enterTo?: string;
  leave?: string;
  leaveFrom?: string;
  leaveTo?: string;
}

export const transitionPresets: Record<TransitionPreset, TransitionStyles> = {
  fade: {
    out: { opacity: 0 },
    in: { opacity: 1 },
    transitionProperty: "opacity",
  },
  scale: {
    out: { opacity: 0, transform: "scale(0.95)" },
    in: { opacity: 1, transform: "scale(1)" },
    transitionProperty: "opacity, transform",
  },
  "slide-up": {
    out: { opacity: 0, transform: "translateY(16px)" },
    in: { opacity: 1, transform: "translateY(0)" },
    transitionProperty: "opacity, transform",
  },
  "slide-down": {
    out: { opacity: 0, transform: "translateY(-16px)" },
    in: { opacity: 1, transform: "translateY(0)" },
    transitionProperty: "opacity, transform",
  },
  "slide-left": {
    out: { opacity: 0, transform: "translateX(16px)" },
    in: { opacity: 1, transform: "translateX(0)" },
    transitionProperty: "opacity, transform",
  },
  "slide-right": {
    out: { opacity: 0, transform: "translateX(-16px)" },
    in: { opacity: 1, transform: "translateX(0)" },
    transitionProperty: "opacity, transform",
  },
  pop: {
    out: { opacity: 0, transform: "scale(0.8)" },
    in: { opacity: 1, transform: "scale(1)" },
    transitionProperty: "opacity, transform",
    timingFunction: "cubic-bezier(0.34, 1.56, 0.64, 1)",
  },
};

/** 状態ごとの inline スタイル */
export function transitionStyle(
  transition: TransitionPreset | TransitionStyles,
  status: TransitionStatus,
  duration: number,
  timingFunction?: string,
): CSSProperties {
  const t =
    typeof transition === "string" ? transitionPresets[transition] : transition;
  const moving: CSSProperties = {
    transitionProperty: t.transitionProperty ?? "all",
    transitionDuration: `${duration}ms`,
    transitionTimingFunction: timingFunction ?? t.timingFunction ?? "ease",
  };
  switch (status) {
    case "exited":
    case "pre-enter":
      return { ...t.out, transitionProperty: "none" };
    case "entering":
    case "pre-exit":
      return { ...t.in, ...moving };
    case "entered":
      return t.in;
    case "exiting":
      return { ...t.out, ...moving };
  }
}

/** 状態ごとのクラス（Headless UI 式） */
export function transitionClassName(
  c: TransitionClassNames | undefined,
  status: TransitionStatus,
): string {
  if (!c) return "";
  const pick = (...names: (string | undefined)[]) =>
    names.filter(Boolean).join(" ");
  switch (status) {
    case "pre-enter":
      return pick(c.enter, c.enterFrom);
    case "entering":
      return pick(c.enter, c.enterTo);
    case "pre-exit":
      return pick(c.leave, c.leaveFrom);
    case "exiting":
      return pick(c.leave, c.leaveTo);
    default:
      return "";
  }
}

const prefersReducedMotion = () =>
  typeof window !== "undefined" &&
  !!window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;

/** 次のフレームで実行（取り消し関数を返す） */
function nextFrame(cb: () => void): () => void {
  if (typeof requestAnimationFrame === "function") {
    let inner = 0;
    const outer = requestAnimationFrame(() => {
      inner = requestAnimationFrame(cb);
    });
    return () => {
      cancelAnimationFrame(outer);
      cancelAnimationFrame(inner);
    };
  }
  const t = setTimeout(cb, 16);
  return () => clearTimeout(t);
}

export interface TransitionProps {
  mounted: boolean;
  transition?: TransitionPreset | TransitionStyles;
  classNames?: TransitionClassNames;
  duration?: number;
  exitDuration?: number;
  timingFunction?: string;
  /** 最初の描画でも入りのアニメーションを流す */
  appear?: boolean;
  keepMounted?: boolean;
  onEnter?: () => void;
  onEntered?: () => void;
  onExit?: () => void;
  onExited?: () => void;
  /** 関数なら (style, className, status) を受け取る。要素なら style / className を合成する */
  children:
    | ReactElement<{ style?: CSSProperties; className?: string }>
    | ((
        style: CSSProperties,
        className: string,
        status: TransitionStatus,
      ) => ReactNode);
}

export function Transition({
  mounted,
  transition,
  classNames,
  duration = 200,
  exitDuration = duration,
  timingFunction,
  appear = false,
  keepMounted = false,
  onEnter,
  onEntered,
  onExit,
  onExited,
  children,
}: TransitionProps) {
  const [status, setStatusState] = useState<TransitionStatus>(
    mounted && !appear ? "entered" : "exited",
  );
  // 効果の中から今の状態を見る（StrictMode の再実行や途中の切り替えでも正しく続きから流す）
  const statusRef = useRef(status);
  const setStatus = (s: TransitionStatus) => {
    statusRef.current = s;
    setStatusState(s);
  };
  const callbacks = useRef({ onEnter, onEntered, onExit, onExited });
  useEffect(() => {
    callbacks.current = { onEnter, onEntered, onExit, onExited };
  });

  useEffect(() => {
    // すでに目的の状態なら何もしない（初回描画・StrictMode の再実行）
    if (
      mounted ? statusRef.current === "entered" : statusRef.current === "exited"
    )
      return;
    const cb = callbacks.current;
    const reduce = prefersReducedMotion();
    const cleanups: (() => void)[] = [];
    if (mounted) {
      cb.onEnter?.();
      if (reduce || duration <= 0) {
        setStatus("entered");
        cb.onEntered?.();
      } else {
        setStatus("pre-enter");
        cleanups.push(
          nextFrame(() => {
            setStatus("entering");
            const t = setTimeout(() => {
              setStatus("entered");
              callbacks.current.onEntered?.();
            }, duration);
            cleanups.push(() => clearTimeout(t));
          }),
        );
      }
    } else {
      cb.onExit?.();
      if (reduce || exitDuration <= 0) {
        setStatus("exited");
        cb.onExited?.();
      } else {
        setStatus("pre-exit");
        cleanups.push(
          nextFrame(() => {
            setStatus("exiting");
            const t = setTimeout(() => {
              setStatus("exited");
              callbacks.current.onExited?.();
            }, exitDuration);
            cleanups.push(() => clearTimeout(t));
          }),
        );
      }
    }
    return () => cleanups.forEach((c) => c());
    // mounted の変化だけで流す（時間の変更で途中から流し直さない）
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [mounted]);

  if (status === "exited" && !keepMounted) return null;
  const ms =
    status === "exiting" || status === "pre-exit" ? exitDuration : duration;
  const base = transition ?? (classNames ? undefined : "fade");
  const style: CSSProperties = {
    ...(base ? transitionStyle(base, status, ms, timingFunction) : {}),
    ...(status === "exited" ? { display: "none" } : {}),
  };
  const className = transitionClassName(classNames, status);
  if (typeof children === "function")
    return <>{children(style, className, status)}</>;
  if (!isValidElement(children)) return null;
  return cloneElement(children, {
    style: { ...children.props.style, ...style },
    className:
      [children.props.className, className].filter(Boolean).join(" ") ||
      undefined,
  });
}

/** 高さから自然に見える時間（ms）を決める（高いほど少し長く、最大 500ms） */
export const collapseDuration = (height: number) =>
  Math.min(500, Math.round(150 + Math.sqrt(Math.max(0, height)) * 8));

export interface CollapseProps extends HTMLAttributes<HTMLDivElement> {
  in: boolean;
  duration?: number;
  timingFunction?: string;
  animateOpacity?: boolean;
  onTransitionEnd?: () => void;
  children?: ReactNode;
}

export function Collapse({
  in: opened,
  duration,
  timingFunction = "ease",
  animateOpacity = true,
  onTransitionEnd,
  style,
  children,
  ...rest
}: CollapseProps) {
  const ref = useRef<HTMLDivElement>(null);
  const [inner, setInner] = useState<CSSProperties>(
    opened ? {} : { height: 0, overflow: "hidden", display: "none" },
  );
  const done = useRef(onTransitionEnd);
  useEffect(() => {
    done.current = onTransitionEnd;
  });
  // 落ち着いた状態（open / closed）と動作中（opening / closing）
  const phase = useRef<"open" | "closed" | "opening" | "closing">(
    opened ? "open" : "closed",
  );

  useEffect(() => {
    if (opened ? phase.current === "open" : phase.current === "closed") return;
    const el = ref.current;
    if (!el) return;
    const reduce = prefersReducedMotion();
    const cleanups: (() => void)[] = [];
    phase.current = opened ? "opening" : "closing";
    const finish = (s: CSSProperties) => {
      phase.current = opened ? "open" : "closed";
      setInner(s);
      done.current?.();
    };
    if (reduce || duration === 0) {
      finish(opened ? {} : { height: 0, overflow: "hidden", display: "none" });
      return;
    }
    const fade = (o: number) => (animateOpacity ? { opacity: o } : {});
    if (opened) {
      setInner({ height: 0, overflow: "hidden", ...fade(0) });
      cleanups.push(
        nextFrame(() => {
          const h = el.scrollHeight;
          const ms = duration ?? collapseDuration(h);
          setInner({
            height: h,
            overflow: "hidden",
            transition: `height ${ms}ms ${timingFunction}, opacity ${ms}ms ${timingFunction}`,
            ...fade(1),
          });
          const t = setTimeout(() => finish({}), ms);
          cleanups.push(() => clearTimeout(t));
        }),
      );
    } else {
      const h = el.scrollHeight;
      const ms = duration ?? collapseDuration(h);
      setInner({ height: h, overflow: "hidden", ...fade(1) });
      cleanups.push(
        nextFrame(() => {
          setInner({
            height: 0,
            overflow: "hidden",
            transition: `height ${ms}ms ${timingFunction}, opacity ${ms}ms ${timingFunction}`,
            ...fade(0),
          });
          const t = setTimeout(
            () => finish({ height: 0, overflow: "hidden", display: "none" }),
            ms,
          );
          cleanups.push(() => clearTimeout(t));
        }),
      );
    }
    return () => cleanups.forEach((c) => c());
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [opened]);

  return (
    <div
      ref={ref}
      aria-hidden={!opened || undefined}
      data-state={opened ? "open" : "closed"}
      {...rest}
      style={{ ...style, ...inner }}
    >
      {children}
    </div>
  );
}
