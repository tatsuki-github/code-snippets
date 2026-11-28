/**
 * DraggableCard — つかんで投げられ、傾きながら元の位置へばねで戻るカード（DraggableCard / DraggableCardContainer）
 *
 * 設計参考: Aceternity UI Draggable Card
 * - Pointer Events とポインターキャプチャでドラッグし、離した瞬間の速度を初速にして、ばね（springStep）で元の位置へ戻す
 * - 速度に応じて傾き（rotateZ）が付き、止まるにつれて水平に戻る。毎フレームの更新は style を直接書き換える（再描画しない）
 * - キーボード: フォーカスして矢印キーで移動（Shift で大きく）、Esc / Home で元の位置へ戻る。操作方法は aria-describedby で伝える
 * - DraggableCardContainer は子のカードを決まった乱数（scatterLayout）で散らして重ね、触ったカードを一番上にする
 * - prefers-reduced-motion では傾けず、ばねの動きを省いてすぐ元の位置に戻す。rAF とポインターは破棄時に解放する
 */

import {
  Children,
  createContext,
  HTMLAttributes,
  KeyboardEvent,
  PointerEvent,
  ReactNode,
  useContext,
  useEffect,
  useId,
  useRef,
  useState,
} from "react";

const cx = (...c: (string | false | null | undefined)[]) =>
  c.filter(Boolean).join(" ");

export type SpringState = { x: number; v: number };

/** ばねの 1 ステップ（半陰的オイラー法）。target へ向かう加速度 = -k(x - target) - c v */
export function springStep(
  s: SpringState,
  target: number,
  dt: number,
  stiffness = 120,
  damping = 12,
): SpringState {
  const a = -stiffness * (s.x - target) - damping * s.v;
  const v = s.v + a * dt;
  return { x: s.x + v * dt, v };
}

/** 速度（px/秒）から傾き（度）。±max に収める */
export const tiltFromVelocity = (vx: number, max = 18) =>
  Math.max(-max, Math.min(max, vx / 60));

/** 決まった種から、count 枚のカードを散らす位置と角度（同じ種なら毎回同じ = SSR でも一致） */
export function scatterLayout(
  count: number,
  seed = 1,
  spreadX = 220,
  spreadY = 120,
) {
  let s = seed >>> 0 || 1;
  const rand = () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 2 ** 32;
  };
  return Array.from({ length: Math.max(0, count) }, () => ({
    x: Math.round((rand() - 0.5) * spreadX),
    y: Math.round((rand() - 0.5) * spreadY),
    rotate: Math.round((rand() - 0.5) * 24),
  }));
}

const StackContext = createContext<{ bringToFront: () => number } | null>(null);

export interface DraggableCardProps extends HTMLAttributes<HTMLDivElement> {
  /** 離したら元の位置へ戻す（false なら投げた先で止まる） */
  snapBack?: boolean;
  /** 矢印キー 1 回で動く量（px）。Shift で 4 倍 */
  keyboardStep?: number;
  /** カードの名前（読み上げ用） */
  label?: string;
  children?: ReactNode;
}

export function DraggableCard({
  snapBack = true,
  keyboardStep = 16,
  label = "カード",
  className,
  style,
  children,
  onPointerDown: userPointerDown,
  onPointerMove: userPointerMove,
  onKeyDown: userKeyDown,
  ...rest
}: DraggableCardProps) {
  const ref = useRef<HTMLDivElement>(null);
  const stack = useContext(StackContext);
  const [z, setZ] = useState<number | undefined>(undefined);
  const [dragging, setDragging] = useState(false);
  const hintId = useId();
  const st = useRef({
    x: 0,
    y: 0,
    vx: 0,
    vy: 0,
    raf: 0,
    last: 0,
    startX: 0,
    startY: 0,
    px: 0,
    py: 0,
    t: 0,
    pointer: -1,
  });
  const reduced = useRef(false);

  useEffect(() => {
    reduced.current =
      window.matchMedia?.("(prefers-reduced-motion: reduce)").matches ?? false;
    const s = st.current;
    return () => {
      if (s.raf) cancelAnimationFrame(s.raf);
    };
  }, []);

  const paint = () => {
    const s = st.current;
    const rot = reduced.current ? 0 : tiltFromVelocity(s.vx);
    if (ref.current)
      ref.current.style.transform = `translate3d(${s.x}px, ${s.y}px, 0) rotate(${rot}deg)`;
  };
  const stop = () => {
    const s = st.current;
    if (s.raf) cancelAnimationFrame(s.raf);
    s.raf = 0;
  };
  const release = (tx: number, ty: number) => {
    const s = st.current;
    stop();
    if (reduced.current || typeof requestAnimationFrame === "undefined") {
      Object.assign(s, { x: tx, y: ty, vx: 0, vy: 0 });
      paint();
      return;
    }
    s.last = 0;
    const tick = (t: number) => {
      const dt = s.last ? Math.min(1 / 30, (t - s.last) / 1000) : 1 / 60;
      s.last = t;
      const nx = springStep({ x: s.x, v: s.vx }, tx, dt);
      const ny = springStep({ x: s.y, v: s.vy }, ty, dt);
      Object.assign(s, { x: nx.x, vx: nx.v, y: ny.x, vy: ny.v });
      const settled =
        Math.abs(s.x - tx) < 0.3 &&
        Math.abs(s.y - ty) < 0.3 &&
        Math.abs(s.vx) < 4 &&
        Math.abs(s.vy) < 4;
      if (settled) Object.assign(s, { x: tx, y: ty, vx: 0, vy: 0, raf: 0 });
      paint();
      if (!settled) s.raf = requestAnimationFrame(tick);
    };
    s.raf = requestAnimationFrame(tick);
  };
  const front = () => stack && setZ(stack.bringToFront());

  const onPointerDown = (e: PointerEvent<HTMLDivElement>) => {
    userPointerDown?.(e);
    if (e.button !== 0) return;
    const s = st.current;
    stop();
    front();
    e.currentTarget.setPointerCapture?.(e.pointerId);
    Object.assign(s, {
      pointer: e.pointerId,
      startX: s.x - e.clientX,
      startY: s.y - e.clientY,
      px: e.clientX,
      py: e.clientY,
      t: e.timeStamp,
      vx: 0,
      vy: 0,
    });
    setDragging(true);
  };
  const onPointerMove = (e: PointerEvent<HTMLDivElement>) => {
    userPointerMove?.(e);
    const s = st.current;
    if (s.pointer !== e.pointerId) return;
    const dt = Math.max(1, e.timeStamp - s.t) / 1000;
    // 速度は直近の動きを重めに平均する
    s.vx = s.vx * 0.3 + ((e.clientX - s.px) / dt) * 0.7;
    s.vy = s.vy * 0.3 + ((e.clientY - s.py) / dt) * 0.7;
    Object.assign(s, {
      x: s.startX + e.clientX,
      y: s.startY + e.clientY,
      px: e.clientX,
      py: e.clientY,
      t: e.timeStamp,
    });
    paint();
  };
  const onPointerEnd = (e: PointerEvent<HTMLDivElement>) => {
    const s = st.current;
    if (s.pointer !== e.pointerId) return;
    s.pointer = -1;
    setDragging(false);
    if (snapBack) release(0, 0);
    else {
      // 投げた先で止める: 速度の分だけ少し進めてから、その位置へばねで落ち着く
      release(s.x + s.vx * 0.15, s.y + s.vy * 0.15);
    }
  };
  const onKeyDown = (e: KeyboardEvent<HTMLDivElement>) => {
    userKeyDown?.(e);
    const s = st.current;
    const step = keyboardStep * (e.shiftKey ? 4 : 1);
    const moves: Record<string, [number, number]> = {
      ArrowLeft: [-step, 0],
      ArrowRight: [step, 0],
      ArrowUp: [0, -step],
      ArrowDown: [0, step],
    };
    if (moves[e.key]) {
      e.preventDefault();
      front();
      stop();
      Object.assign(s, {
        x: s.x + moves[e.key][0],
        y: s.y + moves[e.key][1],
        vx: 0,
        vy: 0,
      });
      paint();
    } else if (e.key === "Escape" || e.key === "Home") {
      e.preventDefault();
      release(0, 0);
    }
  };

  return (
    <div
      {...rest}
      ref={ref}
      role="group"
      aria-roledescription="ドラッグできるカード"
      aria-label={label}
      aria-describedby={hintId}
      tabIndex={0}
      data-dragging={dragging ? "true" : "false"}
      className={cx(
        "relative touch-none select-none rounded-2xl bg-white p-4 shadow-xl ring-1 ring-slate-200 focus:outline-none focus-visible:ring-2 focus-visible:ring-sky-500",
        dragging ? "cursor-grabbing" : "cursor-grab",
        className,
      )}
      style={{
        zIndex: z,
        transform: "translate3d(0px, 0px, 0) rotate(0deg)",
        willChange: "transform",
        ...style,
      }}
      onPointerDown={onPointerDown}
      onPointerMove={onPointerMove}
      onPointerUp={onPointerEnd}
      onPointerCancel={onPointerEnd}
      onKeyDown={onKeyDown}
    >
      <span id={hintId} className="sr-only">
        矢印キーで動かせます。Esc キーで元の位置に戻ります。
      </span>
      {children}
    </div>
  );
}

export interface DraggableCardContainerProps extends HTMLAttributes<HTMLDivElement> {
  /** 子を散らして重ねる（false なら普通に並べる） */
  scatter?: boolean;
  seed?: number;
  children?: ReactNode;
}

/** 子のカードを散らして重ね、触ったカードを一番上に出す入れ物 */
export function DraggableCardContainer({
  scatter = true,
  seed = 7,
  className,
  children,
  ...rest
}: DraggableCardContainerProps) {
  const counter = useRef(1);
  const items = Children.toArray(children);
  const layout = scatterLayout(items.length, seed);
  return (
    <StackContext.Provider value={{ bringToFront: () => ++counter.current }}>
      <div
        className={cx(
          "relative",
          scatter
            ? "flex min-h-[22rem] items-center justify-center overflow-hidden"
            : "flex flex-wrap gap-4",
          className,
        )}
        {...rest}
      >
        {items.map((child, i) =>
          scatter ? (
            <div
              key={i}
              className="absolute"
              style={{
                transform: `translate(${layout[i].x}px, ${layout[i].y}px) rotate(${layout[i].rotate}deg)`,
              }}
            >
              {child}
            </div>
          ) : (
            child
          ),
        )}
      </div>
    </StackContext.Provider>
  );
}
