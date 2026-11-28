/**
 * TiltCard — カーソルに合わせて 3D に傾く・揺れるカード 3 種（TiltCard + CardItem / CometCard / WobbleCard）
 *
 * 設計参考: Aceternity UI 3D Card Effect, Aceternity UI Comet Card, Aceternity UI Wobble Card, daisyUI Hover 3D card
 * - 傾きはカーソルの中心からのずれ（-1〜1）× 最大角。純粋関数 tiltAngles で計算する
 * - TiltCard の中の CardItem は translateZ で手前に浮く（ホバー中だけ）。キーボードで中にフォーカスが入っても浮かせる
 * - 傾きはマウス・ペンのときだけ。タッチ端末では傾けずにそのまま読める
 * - prefers-reduced-motion では傾き・浮き・揺れをすべて止める
 */

import {
  createContext,
  CSSProperties,
  ElementType,
  FocusEvent,
  HTMLAttributes,
  PointerEvent,
  ReactNode,
  useContext,
  useEffect,
  useState,
} from "react";

const cx = (...c: (string | false | null | undefined)[]) =>
  c.filter(Boolean).join(" ");

type Rect = { left: number; top: number; width: number; height: number };

/** カーソルの位置から、要素中心を 0 とした -1〜1 のずれ */
export function normalizedPoint(rect: Rect, clientX: number, clientY: number) {
  const clamp = (v: number) => Math.max(-1, Math.min(1, v));
  return {
    x: rect.width ? clamp(((clientX - rect.left) / rect.width) * 2 - 1) : 0,
    y: rect.height ? clamp(((clientY - rect.top) / rect.height) * 2 - 1) : 0,
  };
}

/** 傾き角（度）。右に寄ると右奥へ（rotateY +）、上に寄ると上奥へ（rotateX +）倒れる */
export function tiltAngles(
  rect: Rect,
  clientX: number,
  clientY: number,
  max = 12,
) {
  const p = normalizedPoint(rect, clientX, clientY);
  const r = (v: number) => Math.round(v * 100) / 100 || 0;
  return { rotateX: r(-p.y * max), rotateY: r(p.x * max) };
}

function useReducedMotion() {
  const [reduced, setReduced] = useState(false);
  useEffect(() => {
    const mq =
      typeof window !== "undefined" && window.matchMedia
        ? window.matchMedia("(prefers-reduced-motion: reduce)")
        : null;
    if (!mq) return;
    const on = () => setReduced(mq.matches);
    on();
    mq.addEventListener?.("change", on);
    return () => mq.removeEventListener?.("change", on);
  }, []);
  return reduced;
}

const isFinePointer = (e: PointerEvent) =>
  e.pointerType === "mouse" || e.pointerType === "pen";

/** ホバー・フォーカス中か、と傾きを持つ共通の状態 */
function useTilt(max: number) {
  const reduced = useReducedMotion();
  const [angles, setAngles] = useState({ rotateX: 0, rotateY: 0 });
  const [point, setPoint] = useState({ x: 0, y: 0 });
  const [hover, setHover] = useState(false);
  const [focus, setFocus] = useState(false);
  const handlers = {
    onPointerMove: (e: PointerEvent<HTMLElement>) => {
      if (!isFinePointer(e)) return;
      setHover(true);
      const rect = e.currentTarget.getBoundingClientRect();
      setPoint(normalizedPoint(rect, e.clientX, e.clientY));
      if (!reduced) setAngles(tiltAngles(rect, e.clientX, e.clientY, max));
    },
    onPointerLeave: () => {
      setHover(false);
      setAngles({ rotateX: 0, rotateY: 0 });
      setPoint({ x: 0, y: 0 });
    },
    onFocus: () => setFocus(true),
    onBlur: (e: FocusEvent<HTMLElement>) => {
      if (!e.currentTarget.contains(e.relatedTarget as Node | null))
        setFocus(false);
    },
  };
  return { reduced, angles, point, active: hover || focus, handlers };
}

const TiltContext = createContext<{ active: boolean; reduced: boolean }>({
  active: false,
  reduced: false,
});

export interface TiltCardProps extends HTMLAttributes<HTMLDivElement> {
  /** 最大の傾き（度） */
  maxTilt?: number;
  perspective?: number;
  children?: ReactNode;
}

/** カーソルに合わせて 3D で傾くカード。中に CardItem を置くと浮き上がる */
export function TiltCard({
  maxTilt = 12,
  perspective = 1000,
  className,
  style,
  children,
  onPointerMove,
  onPointerLeave,
  onFocus,
  onBlur,
  ...rest
}: TiltCardProps) {
  const t = useTilt(maxTilt);
  return (
    <div style={{ perspective }} className="inline-block">
      <div
        data-active={t.active ? "true" : "false"}
        className={cx(
          "relative rounded-xl transition-transform duration-200 ease-out motion-reduce:transition-none",
          className,
        )}
        style={{
          transformStyle: "preserve-3d",
          transform: `rotateX(${t.angles.rotateX}deg) rotateY(${t.angles.rotateY}deg)`,
          ...style,
        }}
        onPointerMove={(e) => {
          onPointerMove?.(e);
          t.handlers.onPointerMove(e);
        }}
        onPointerLeave={(e) => {
          onPointerLeave?.(e);
          t.handlers.onPointerLeave();
        }}
        onFocus={(e) => {
          onFocus?.(e);
          t.handlers.onFocus();
        }}
        onBlur={(e) => {
          onBlur?.(e);
          t.handlers.onBlur(e);
        }}
        {...rest}
      >
        <TiltContext.Provider value={{ active: t.active, reduced: t.reduced }}>
          {children}
        </TiltContext.Provider>
      </div>
    </div>
  );
}

export interface CardItemProps extends HTMLAttributes<HTMLElement> {
  as?: ElementType;
  /** 浮かせる量（px） */
  translateZ?: number;
  rotateZ?: number;
  children?: ReactNode;
  [key: string]: unknown;
}

/** TiltCard の中で、ホバー・フォーカス中だけ手前（translateZ）に浮く要素 */
export function CardItem({
  as: Tag = "div",
  translateZ = 0,
  rotateZ = 0,
  className,
  style,
  children,
  ...rest
}: CardItemProps) {
  const { active, reduced } = useContext(TiltContext);
  const on = active && !reduced;
  const s: CSSProperties = {
    transform: on
      ? `translateZ(${translateZ}px) rotateZ(${rotateZ}deg)`
      : "translateZ(0) rotateZ(0deg)",
    transformStyle: "preserve-3d",
    ...(style as CSSProperties),
  };
  return (
    <Tag
      className={cx(
        "transition-transform duration-300 ease-out motion-reduce:transition-none",
        className as string,
      )}
      style={s}
      {...rest}
    >
      {children}
    </Tag>
  );
}

export interface CometCardProps extends HTMLAttributes<HTMLDivElement> {
  maxTilt?: number;
  children?: ReactNode;
}

/** 遠近の強い傾きと、カーソルについてくる光沢のカード */
export function CometCard({
  maxTilt = 18,
  className,
  style,
  children,
  onPointerMove,
  onPointerLeave,
  onFocus,
  onBlur,
  ...rest
}: CometCardProps) {
  const t = useTilt(maxTilt);
  const gx = 50 + t.point.x * 50;
  const gy = 50 + t.point.y * 50;
  const lift = t.active && !t.reduced;
  return (
    <div style={{ perspective: 600 }} className="inline-block">
      <div
        data-active={t.active ? "true" : "false"}
        className={cx(
          "relative overflow-hidden rounded-2xl shadow-xl transition-transform duration-200 ease-out motion-reduce:transition-none",
          className,
        )}
        style={{
          transform: `rotateX(${t.angles.rotateX}deg) rotateY(${t.angles.rotateY}deg) translateZ(${lift ? 24 : 0}px) scale(${lift ? 1.03 : 1})`,
          ...style,
        }}
        onPointerMove={(e) => {
          onPointerMove?.(e);
          t.handlers.onPointerMove(e);
        }}
        onPointerLeave={(e) => {
          onPointerLeave?.(e);
          t.handlers.onPointerLeave();
        }}
        onFocus={(e) => {
          onFocus?.(e);
          t.handlers.onFocus();
        }}
        onBlur={(e) => {
          onBlur?.(e);
          t.handlers.onBlur(e);
        }}
        {...rest}
      >
        {children}
        <div
          aria-hidden="true"
          className={cx(
            "pointer-events-none absolute inset-0 transition-opacity duration-300 motion-reduce:transition-none",
            t.active ? "opacity-100" : "opacity-0",
          )}
          style={{
            background: `radial-gradient(circle at ${gx}% ${gy}%, rgba(255,255,255,.45), rgba(255,255,255,0) 55%)`,
            mixBlendMode: "overlay",
          }}
        />
      </div>
    </div>
  );
}

export interface WobbleCardProps extends HTMLAttributes<HTMLDivElement> {
  /** ずれの強さ（px、端に寄ったときの最大） */
  intensity?: number;
  children?: ReactNode;
}

/** カーソルと反対へ中身がずれ、少し拡大して揺れるカード */
export function WobbleCard({
  intensity = 10,
  className,
  style,
  children,
  onPointerMove,
  onPointerLeave,
  onFocus,
  onBlur,
  ...rest
}: WobbleCardProps) {
  const t = useTilt(0);
  const on = t.active && !t.reduced;
  const dx = on ? -t.point.x * intensity : 0;
  const dy = on ? -t.point.y * intensity : 0;
  return (
    <div
      data-active={t.active ? "true" : "false"}
      className={cx(
        "relative overflow-hidden rounded-2xl bg-indigo-700 text-white transition-transform duration-300 ease-out motion-reduce:transition-none",
        className,
      )}
      style={{
        transform: `translate3d(${dx * 0.5}px, ${dy * 0.5}px, 0) scale(${on ? 1.02 : 1})`,
        ...style,
      }}
      onPointerMove={(e) => {
        onPointerMove?.(e);
        t.handlers.onPointerMove(e);
      }}
      onPointerLeave={(e) => {
        onPointerLeave?.(e);
        t.handlers.onPointerLeave();
      }}
      onFocus={(e) => {
        onFocus?.(e);
        t.handlers.onFocus();
      }}
      onBlur={(e) => {
        onBlur?.(e);
        t.handlers.onBlur(e);
      }}
      {...rest}
    >
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -inset-4 transition-transform duration-300 ease-out motion-reduce:transition-none"
        style={{
          background:
            "radial-gradient(circle at 20% 20%, rgba(255,255,255,.18), transparent 50%), radial-gradient(circle at 80% 90%, rgba(0,0,0,.25), transparent 50%)",
          transform: `translate3d(${-dx}px, ${-dy}px, 0)`,
        }}
      />
      <div
        className="relative p-6 transition-transform duration-300 ease-out motion-reduce:transition-none"
        style={{
          transform: `translate3d(${dx}px, ${dy}px, 0) scale(${on ? 1.03 : 1})`,
        }}
      >
        {children}
      </div>
    </div>
  );
}
