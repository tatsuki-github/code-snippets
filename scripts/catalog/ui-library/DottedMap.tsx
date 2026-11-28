/**
 * DottedMap — 陸を点で描いた世界地図。指定地点に印を置き（DottedMap）、地点間を弧で結んで線を伸ばす（WorldMap）
 *
 * 設計参考: Magic UI Dotted Map, Aceternity World Map
 * - 陸の点は worldLand.ts の landGrid（緯度経度の格子のうち陸だけ）。正距円筒図法で projectLatLon して SVG に置く
 * - 数千の点は 1 本の path（長さ 0 の線＋丸い線端）にまとめて描き、DOM を軽く保つ
 * - WorldMap の弧は 2 点の中点を上へ持ち上げた二次ベジェ（arcPath）。pathLength=1 の dashoffset で順に伸ばす
 * - SVG は role="img" + title。地点名は sr-only の一覧でも伝える。reduced-motion では線を最初から描き、脈動しない
 */

import { ReactNode, useId, useMemo } from "react";
import { landGrid } from "./worldLand";

export interface MapPoint {
  lat: number;
  lon: number;
  label?: string;
}

export interface MapView {
  width: number;
  height: number;
  minLat?: number;
  maxLat?: number;
}

/** 正距円筒図法で緯度経度を SVG 座標へ */
export function projectLatLon(
  lat: number,
  lon: number,
  { width, height, minLat = -60, maxLat = 84 }: MapView,
) {
  return {
    x: ((lon + 180) / 360) * width,
    y: ((maxLat - lat) / (maxLat - minLat)) * height,
  };
}

/** 2 点を結ぶ、上へふくらんだ二次ベジェの d 属性 */
export function arcPath(
  a: { x: number; y: number },
  b: { x: number; y: number },
  bend = 0.3,
): string {
  const mx = (a.x + b.x) / 2;
  const dist = Math.hypot(b.x - a.x, b.y - a.y);
  const my = Math.min(a.y, b.y) - dist * bend;
  const r = (n: number) => Math.round(n * 10) / 10;
  return `M${r(a.x)} ${r(a.y)} Q${r(mx)} ${r(my)} ${r(b.x)} ${r(b.y)}`;
}

/** 陸の点をまとめた path の d 属性 */
export function dotsPath(step: number, view: MapView): string {
  return landGrid(step, view.minLat, view.maxLat)
    .map((p) => {
      const { x, y } = projectLatLon(p.lat, p.lon, view);
      return `M${Math.round(x * 10) / 10} ${Math.round(y * 10) / 10}h0`;
    })
    .join("");
}

const W = 800;
const VIEW: MapView = { width: W, height: 320 };

interface DottedMapProps {
  markers?: MapPoint[];
  /** 格子の間隔（度） */
  step?: number;
  dotColor?: string;
  markerColor?: string;
  "aria-label"?: string;
  className?: string;
  children?: ReactNode;
}

function MapBase({
  markers = [],
  step = 2.5,
  dotColor = "#cbd5e1",
  markerColor = "#0ea5e9",
  "aria-label": ariaLabel = "世界地図",
  className = "",
  children,
}: DottedMapProps) {
  const titleId = useId();
  const d = useMemo(() => dotsPath(step, VIEW), [step]);
  const dotSize = Math.max(1.5, (step / 360) * W * 0.55);
  const pts = markers.map((m) => ({
    ...m,
    ...projectLatLon(m.lat, m.lon, VIEW),
  }));
  return (
    <div className={["relative w-full", className].join(" ")}>
      <style>{`@keyframes dmap-pulse{from{r:4;opacity:.7}to{r:14;opacity:0}}@keyframes dmap-draw{to{stroke-dashoffset:0}}@media (prefers-reduced-motion: reduce){[data-dmap-anim]{animation:none!important;stroke-dashoffset:0!important;opacity:0}}`}</style>
      <svg
        viewBox={`0 0 ${VIEW.width} ${VIEW.height}`}
        role="img"
        aria-labelledby={titleId}
        className="h-auto w-full"
      >
        <title id={titleId}>{ariaLabel}</title>
        <path
          d={d}
          stroke={dotColor}
          strokeWidth={dotSize}
          strokeLinecap="round"
          fill="none"
        />
        {children}
        {pts.map((p, i) => (
          <g key={`${p.lat}-${p.lon}-${i}`}>
            <circle
              data-dmap-anim=""
              cx={p.x}
              cy={p.y}
              r={4}
              fill={markerColor}
              style={{
                animation: `dmap-pulse 1.8s ease-out ${i * 0.25}s infinite`,
              }}
            />
            <circle
              cx={p.x}
              cy={p.y}
              r={3.5}
              fill={markerColor}
              stroke="#fff"
              strokeWidth={1.5}
            />
          </g>
        ))}
      </svg>
      {pts.some((p) => p.label) && (
        <ul className="sr-only" aria-label="地点">
          {pts.map(
            (p, i) => p.label && <li key={`${p.label}-${i}`}>{p.label}</li>,
          )}
        </ul>
      )}
    </div>
  );
}

export function DottedMap(props: DottedMapProps) {
  return <MapBase {...props} />;
}

export interface MapConnection {
  from: MapPoint;
  to: MapPoint;
}

interface WorldMapProps extends Omit<DottedMapProps, "markers" | "children"> {
  connections: MapConnection[];
  lineColor?: string;
  /** 1 本あたりの描画秒数 */
  duration?: number;
}

export function WorldMap({
  connections,
  lineColor = "#6366f1",
  duration = 1.2,
  ...rest
}: WorldMapProps) {
  const gradId = useId().replace(/[^a-zA-Z0-9_-]/g, "");
  // 同じ地点は 1 度だけ印を付ける
  const markers = useMemo(() => {
    const seen = new Map<string, MapPoint>();
    for (const c of connections)
      for (const p of [c.from, c.to]) seen.set(`${p.lat},${p.lon}`, p);
    return [...seen.values()];
  }, [connections]);
  return (
    <MapBase markers={markers} {...rest}>
      <defs>
        <linearGradient id={`wm-${gradId}`} x1="0" x2="1" y1="0" y2="0">
          <stop offset="0%" stopColor={lineColor} stopOpacity="0.2" />
          <stop offset="50%" stopColor={lineColor} />
          <stop offset="100%" stopColor={lineColor} stopOpacity="0.2" />
        </linearGradient>
      </defs>
      {connections.map((c, i) => {
        const a = projectLatLon(c.from.lat, c.from.lon, VIEW);
        const b = projectLatLon(c.to.lat, c.to.lon, VIEW);
        return (
          <path
            key={i}
            d={arcPath(a, b)}
            pathLength={1}
            fill="none"
            stroke={`url(#wm-${gradId})`}
            strokeWidth={1.6}
            strokeLinecap="round"
            strokeDasharray="1"
            strokeDashoffset="1"
            data-dmap-draw=""
            style={{
              animation: `dmap-draw ${duration}s ease-out ${i * 0.4}s forwards`,
            }}
          />
        );
      })}
      <style>{`@media (prefers-reduced-motion: reduce){[data-dmap-draw]{animation:none!important;stroke-dashoffset:0!important}}`}</style>
    </MapBase>
  );
}
