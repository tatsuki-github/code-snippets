/**
 * LiquidGlass — 背景を屈折させて見せるガラス面（backdrop-filter + SVG 変位フィルター）
 *
 * 設計参考: Aceternity UI Liquid Glass
 * - 背面を backdrop-filter の blur と url(#変位フィルター)（feTurbulence → feDisplacementMap）でゆがめ、縁に内側の光を足す
 * - 対応状況を CSS.supports で調べて 3 段階に切り替える（detectGlassSupport）: 屈折あり / ぼかしだけ / 半透明の板
 *   SVG を backdrop-filter に使えるのは主に Chromium 系なので、Safari・Firefox はぼかしだけ、非対応は半透明で代替する
 * - 背面を写す層は z-index を作らずに重ねる（重ね合わせの文脈が変わると写す背景が変わるため）。初回描画（SSR）は「半透明の板」で出し、ブラウザで調べてから上げる。光の層・フィルターは aria-hidden
 * - ポインターに合わせてハイライトが動く。prefers-reduced-motion ではハイライトを固定する
 */

import {
  CSSProperties,
  PointerEvent,
  ReactNode,
  useEffect,
  useId,
  useRef,
  useState,
} from "react";

export type GlassSupport = "refraction" | "blur" | "none";

/** CSS.supports 相当の関数と userAgent から、使える表現の段階を決める */
export function detectGlassSupport(
  supports: (property: string, value: string) => boolean,
  userAgent = "",
): GlassSupport {
  const blur =
    supports("backdrop-filter", "blur(2px)") ||
    supports("-webkit-backdrop-filter", "blur(2px)");
  if (!blur) return "none";
  const chromium = /Chrome\/|Chromium\/|Edg\//.test(userAgent);
  const safariOrFirefox =
    /Firefox\//.test(userAgent) || (/Safari\//.test(userAgent) && !chromium);
  if (!safariOrFirefox && supports("backdrop-filter", "url(#glass) blur(2px)"))
    return "refraction";
  return "blur";
}

/** 段階ごとの backdrop-filter と背景 */
export function glassLayerStyle(
  support: GlassSupport,
  filterId: string,
  blur: number,
  tint: string,
): CSSProperties {
  if (support === "none") return { background: "rgba(255,255,255,0.72)" };
  const value =
    support === "refraction"
      ? `url(#${filterId}) blur(${blur}px) saturate(1.6)`
      : `blur(${blur * 2}px) saturate(1.6)`;
  return {
    backdropFilter: value,
    WebkitBackdropFilter: value,
    background: tint,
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
    const sync = () => setReduced(mq.matches);
    sync();
    mq.addEventListener?.("change", sync);
    return () => mq.removeEventListener?.("change", sync);
  }, []);
  return reduced;
}

export interface LiquidGlassProps {
  children?: ReactNode;
  /** 角丸（px） */
  radius?: number;
  /** ぼかし（px） */
  blur?: number;
  /** ゆがみの強さ（feDisplacementMap の scale） */
  distortion?: number;
  /** ゆがみの細かさ（feTurbulence の baseFrequency） */
  frequency?: number;
  /** ガラスの色味 */
  tint?: string;
  className?: string;
}

export function LiquidGlass({
  children,
  radius = 24,
  blur = 3,
  distortion = 60,
  frequency = 0.008,
  tint = "rgba(255,255,255,0.12)",
  className = "",
}: LiquidGlassProps) {
  const filterId = `glass-${useId().replace(/[^a-zA-Z0-9_-]/g, "")}`;
  const [support, setSupport] = useState<GlassSupport>("none");
  const highlightRef = useRef<HTMLDivElement>(null);
  const reduced = useReducedMotion();

  useEffect(() => {
    if (typeof CSS === "undefined" || typeof CSS.supports !== "function")
      return;
    setSupport(
      detectGlassSupport((p, v) => CSS.supports(p, v), navigator.userAgent),
    );
  }, []);

  const onPointerMove = (e: PointerEvent<HTMLDivElement>) => {
    if (reduced || !highlightRef.current) return;
    const r = e.currentTarget.getBoundingClientRect();
    highlightRef.current.style.background = `radial-gradient(circle at ${e.clientX - r.left}px ${e.clientY - r.top}px, rgba(255,255,255,0.35), transparent 45%)`;
  };

  return (
    <div
      data-glass={support}
      data-motion={reduced ? "reduced" : "full"}
      onPointerMove={onPointerMove}
      className={["relative overflow-hidden", className].join(" ")}
      style={{ borderRadius: radius }}
    >
      <svg
        aria-hidden="true"
        focusable="false"
        width="0"
        height="0"
        className="absolute"
      >
        <filter
          id={filterId}
          x="0"
          y="0"
          width="100%"
          height="100%"
          colorInterpolationFilters="sRGB"
        >
          <feTurbulence
            type="fractalNoise"
            baseFrequency={frequency}
            numOctaves={2}
            seed={7}
            result="noise"
          />
          <feGaussianBlur in="noise" stdDeviation={2} result="soft" />
          <feDisplacementMap
            in="SourceGraphic"
            in2="soft"
            scale={distortion}
            xChannelSelector="R"
            yChannelSelector="G"
          />
        </filter>
      </svg>
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0"
        style={{
          borderRadius: radius,
          ...glassLayerStyle(support, filterId, blur, tint),
        }}
      />
      <div
        ref={highlightRef}
        aria-hidden="true"
        className="pointer-events-none absolute inset-0"
        style={{
          borderRadius: radius,
          background:
            "radial-gradient(circle at 30% 0%, rgba(255,255,255,0.35), transparent 45%)",
        }}
      />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0"
        style={{
          borderRadius: radius,
          boxShadow:
            "inset 1px 1px 0 rgba(255,255,255,0.65), inset -1px -1px 0 rgba(255,255,255,0.2), inset 0 0 18px rgba(255,255,255,0.18), 0 10px 30px rgba(15,23,42,0.25)",
        }}
      />
      <div className="relative">{children}</div>
    </div>
  );
}
