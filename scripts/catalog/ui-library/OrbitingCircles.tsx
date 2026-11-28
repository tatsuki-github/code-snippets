/**
 * OrbitingCircles — 中心の周りを小さなアイコンが周回する装飾（連携サービスの一覧など）
 *
 * 設計参考: Magic UI Orbiting Circles
 * - アイコンの初期位置は純粋関数 orbitPositions で円周上に等間隔に置く（startAngle で回転をずらせる）
 * - 軌道ごとに半径・1 周の秒数（duration）・逆回転（reverse）を指定。周回は CSS の回転で、アイコン自体は逆回転して正立を保つ
 * - 軌道の円（path）は装飾として aria-hidden の SVG。全体の意味は aria-label（role="img"）で伝える
 * - prefers-reduced-motion では止めて、配置だけを見せる
 */

import { Children, CSSProperties, ReactNode } from "react";

/** count 個を半径 radius の円周に等間隔で置いたときの中心からの座標（0 度 = 真上、時計回り） */
export function orbitPositions(
  count: number,
  radius: number,
  startAngle = 0,
): { x: number; y: number; angle: number }[] {
  return Array.from({ length: count }, (_, i) => {
    const angle = startAngle + (360 / Math.max(1, count)) * i;
    const rad = (angle * Math.PI) / 180;
    return {
      x: Math.round(Math.sin(rad) * radius * 1000) / 1000 || 0,
      y: Math.round(-Math.cos(rad) * radius * 1000) / 1000 || 0,
      angle,
    };
  });
}

interface OrbitProps {
  children: ReactNode;
  radius?: number;
  /** 1 周の秒数 */
  duration?: number;
  reverse?: boolean;
  startAngle?: number;
  iconSize?: number;
  path?: boolean;
}

/** 1 本の軌道 */
export function Orbit({
  children,
  radius = 80,
  duration = 20,
  reverse = false,
  startAngle = 0,
  iconSize = 36,
  path = true,
}: OrbitProps) {
  const items = Children.toArray(children);
  const pos = orbitPositions(items.length, radius, startAngle);
  // reverse のとき軌道は反時計回り、アイコンは時計回り
  const ring: CSSProperties = {
    animation: `${reverse ? "orbit-ccw" : "orbit-cw"} ${duration}s linear infinite`,
  };
  const icon: CSSProperties = {
    animation: `${reverse ? "orbit-cw" : "orbit-ccw"} ${duration}s linear infinite`,
  };
  return (
    <>
      {path && (
        <svg
          aria-hidden="true"
          className="pointer-events-none absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 overflow-visible"
          width={radius * 2}
          height={radius * 2}
        >
          <circle
            cx={radius}
            cy={radius}
            r={radius}
            fill="none"
            className="stroke-slate-300"
            strokeWidth="1"
            strokeDasharray="4 4"
          />
        </svg>
      )}
      <div
        data-orbit=""
        className="absolute left-1/2 top-1/2 h-0 w-0"
        style={ring}
      >
        {items.map((child, i) => (
          <div
            key={i}
            className="absolute"
            style={{
              left: pos[i].x - iconSize / 2,
              top: pos[i].y - iconSize / 2,
              width: iconSize,
              height: iconSize,
            }}
          >
            <div
              data-orbit=""
              className="flex h-full w-full items-center justify-center"
              style={icon}
            >
              {child}
            </div>
          </div>
        ))}
      </div>
    </>
  );
}

interface OrbitingCirclesProps {
  /** 中心に置くもの */
  center?: ReactNode;
  /** Orbit を 1 本以上 */
  children: ReactNode;
  size?: number;
  "aria-label"?: string;
  className?: string;
}

export function OrbitingCircles({
  center,
  children,
  size = 320,
  "aria-label": ariaLabel,
  className = "",
}: OrbitingCirclesProps) {
  return (
    <div
      role={ariaLabel ? "img" : undefined}
      aria-label={ariaLabel}
      aria-hidden={ariaLabel ? undefined : true}
      className={["relative mx-auto overflow-hidden", className].join(" ")}
      style={{ width: size, height: size }}
    >
      <style>{`@keyframes orbit-cw{to{transform:rotate(360deg)}}@keyframes orbit-ccw{to{transform:rotate(-360deg)}}@media (prefers-reduced-motion: reduce){[data-orbit]{animation:none!important}}`}</style>
      {children}
      {center && (
        <div className="absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2">
          {center}
        </div>
      )}
    </div>
  );
}
