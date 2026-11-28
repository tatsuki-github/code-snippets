/**
 * InteractiveGrid — カーソルやクリックに反応する升目の背景（ホバーで光る方眼・斜めの箱・クリックの波紋・浮き上がる立方体）
 *
 * 設計参考: Magic UI Interactive Grid Pattern, Aceternity Background Boxes, Aceternity Background Ripple Effect, Aceternity Background Cubes Grid
 * - InteractiveGridPattern / BackgroundRippleEffect / CubesGrid はポインター位置を外枠で受けて升目を計算する（上に重ねた中身があっても反応する）
 * - BackgroundBoxes は斜めに変形した箱ごとにホバーを受ける。色は DOM に直接付け外しし、何百個あっても再描画しない
 * - 背景の絵そのものは aria-hidden。操作しても情報は増えない装飾なので、キーボード操作は持たない
 * - prefers-reduced-motion では残像・波紋・浮き上がりのアニメーションをやめ、その場で色が変わるだけにする
 * - 色・升目の大きさは props で変えられる。子要素なしなら親を absolute inset-0 で覆う
 */

import {
  CSSProperties,
  MouseEvent,
  PointerEvent,
  ReactNode,
  Ref,
  useEffect,
  useId,
  useRef,
  useState,
} from "react";

const cx = (...c: (string | false | null | undefined)[]) =>
  c.filter(Boolean).join(" ");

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

/** 要素の大きさを測る（ResizeObserver がなければ fallback のまま） */
function useSize<T extends Element>(fallback: [number, number]) {
  const ref = useRef<T>(null);
  const [size, setSize] = useState(fallback);
  useEffect(() => {
    const el = ref.current;
    if (!el || typeof ResizeObserver === "undefined") return;
    const ro = new ResizeObserver(() => {
      const r = el.getBoundingClientRect();
      if (r.width && r.height) setSize([r.width, r.height]);
    });
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  return [ref, size] as const;
}

/** 座標（px）がどの升目か [列, 行]。範囲外は null */
export function cellAt(
  x: number,
  y: number,
  size: number,
  cols = Infinity,
  rows = Infinity,
): [number, number] | null {
  if (x < 0 || y < 0 || size <= 0) return null;
  const c = Math.floor(x / size);
  const r = Math.floor(y / size);
  return c < cols && r < rows ? [c, r] : null;
}

/** 波紋の遅れ（ms）。押した升目からの距離に比例 */
export const rippleDelay = (
  col: number,
  row: number,
  origin: [number, number],
  step = 55,
) => Math.round(Math.hypot(col - origin[0], row - origin[1]) * step);

/** カーソルからの距離に応じた浮き上がり量（radius の外は 0） */
export const liftFor = (distance: number, radius: number, max: number) =>
  distance >= radius ? 0 : +(max * (1 - distance / radius) ** 2).toFixed(2);

/** 行・列から色を決める（同じ箱はいつも同じ色） */
export const boxColor = (row: number, col: number, colors: string[]) =>
  colors.length
    ? colors[Math.abs(row * 31 + col * 17) % colors.length]
    : "transparent";

const isControl = (t: EventTarget | null) =>
  t instanceof Element &&
  !!t.closest("a,button,input,select,textarea,label,[role='button']");

interface ShellProps {
  children?: ReactNode;
  className?: string;
  style?: CSSProperties;
  reduced: boolean;
  layer: ReactNode;
  rootRef?: Ref<HTMLDivElement>;
  contentClassName?: string;
  handlers?: {
    onPointerMove?: (e: PointerEvent<HTMLDivElement>) => void;
    onPointerLeave?: () => void;
    onClick?: (e: MouseEvent<HTMLDivElement>) => void;
  };
  layerInteractive?: boolean;
}

function Shell({
  children,
  className,
  style,
  reduced,
  layer,
  rootRef,
  handlers,
  contentClassName = "relative",
  layerInteractive,
}: ShellProps) {
  const motion = reduced ? "reduce" : "full";
  if (children == null) {
    return (
      <div
        ref={rootRef}
        aria-hidden
        data-motion={motion}
        className={cx("absolute inset-0 overflow-hidden", className)}
        style={style}
        {...handlers}
      >
        {layer}
      </div>
    );
  }
  return (
    <div
      ref={rootRef}
      data-motion={motion}
      className={cx("relative overflow-hidden", className)}
      style={style}
      {...handlers}
    >
      <div
        aria-hidden
        className={cx(
          "absolute inset-0 overflow-hidden",
          !layerInteractive && "pointer-events-none",
        )}
      >
        {layer}
      </div>
      <div className={contentClassName}>{children}</div>
    </div>
  );
}

const relPoint = (e: {
  clientX: number;
  clientY: number;
  currentTarget: Element;
}) => {
  const r = e.currentTarget.getBoundingClientRect();
  return [e.clientX - r.left, e.clientY - r.top] as const;
};

/* ------------------------------ InteractiveGridPattern ------------------------------ */

export interface InteractiveGridPatternProps {
  children?: ReactNode;
  className?: string;
  style?: CSSProperties;
  size?: number;
  color?: string;
  /** ホバーした升目の色 */
  hoverColor?: string;
  /** 残像を何升目分残すか（0 で残さない） */
  trail?: number;
}

export function InteractiveGridPattern({
  children,
  className,
  style,
  size = 40,
  color = "rgb(148 163 184 / 0.35)",
  hoverColor = "rgb(99 102 241 / 0.35)",
  trail = 8,
}: InteractiveGridPatternProps) {
  const reduced = useReducedMotion();
  const id = `igp-${useId().replace(/[^a-zA-Z0-9_-]/g, "")}`;
  const [hover, setHover] = useState<[number, number] | null>(null);
  const [trails, setTrails] = useState<{ key: number; c: number; r: number }[]>(
    [],
  );
  const seq = useRef(0);

  const onPointerMove = (e: PointerEvent<HTMLDivElement>) => {
    const [x, y] = relPoint(e);
    const cell = cellAt(x, y, size);
    if (!cell || (hover && hover[0] === cell[0] && hover[1] === cell[1]))
      return;
    if (hover && !reduced && trail > 0)
      setTrails((t) =>
        [...t, { key: ++seq.current, c: hover[0], r: hover[1] }].slice(-trail),
      );
    setHover(cell);
  };

  const layer = (
    <svg className="absolute inset-0 h-full w-full">
      <style>{`@keyframes igp-fade{from{opacity:1}to{opacity:0}}`}</style>
      <defs>
        <pattern
          id={id}
          width={size}
          height={size}
          patternUnits="userSpaceOnUse"
        >
          <path d={`M${size} 0H0V${size}`} fill="none" stroke={color} />
        </pattern>
      </defs>
      <rect width="100%" height="100%" fill={`url(#${id})`} />
      {trails.map((t) => (
        <rect
          key={t.key}
          x={t.c * size + 0.5}
          y={t.r * size + 0.5}
          width={size - 1}
          height={size - 1}
          fill={hoverColor}
          style={{ animation: "igp-fade 0.9s ease-out forwards" }}
          onAnimationEnd={() =>
            setTrails((list) => list.filter((x) => x.key !== t.key))
          }
        />
      ))}
      {hover && (
        <rect
          data-igp-hover=""
          x={hover[0] * size + 0.5}
          y={hover[1] * size + 0.5}
          width={size - 1}
          height={size - 1}
          fill={hoverColor}
        />
      )}
    </svg>
  );
  return (
    <Shell
      reduced={reduced}
      className={className}
      style={style}
      layer={layer}
      handlers={{ onPointerMove, onPointerLeave: () => setHover(null) }}
    >
      {children}
    </Shell>
  );
}

/* ------------------------------ BackgroundBoxes ------------------------------ */

export interface BackgroundBoxesProps {
  children?: ReactNode;
  className?: string;
  style?: CSSProperties;
  rows?: number;
  cols?: number;
  /** ホバーで付く色（箱ごとに決まる） */
  colors?: string[];
  borderColor?: string;
}

const BOX_COLORS = [
  "rgb(125 211 252)",
  "rgb(249 168 212)",
  "rgb(134 239 172)",
  "rgb(253 224 71)",
  "rgb(252 165 165)",
  "rgb(216 180 254)",
  "rgb(147 197 253)",
  "rgb(165 180 252)",
];

export function BackgroundBoxes({
  children,
  className,
  style,
  rows = 40,
  cols = 30,
  colors = BOX_COLORS,
  borderColor = "rgb(51 65 85)",
}: BackgroundBoxesProps) {
  const reduced = useReducedMotion();
  const enter = (e: MouseEvent<HTMLDivElement>) => {
    const el = e.currentTarget;
    el.style.transitionDuration = "0s";
    el.style.backgroundColor = el.dataset.color ?? "";
  };
  const leave = (e: MouseEvent<HTMLDivElement>) => {
    const el = e.currentTarget;
    el.style.transitionDuration = reduced ? "0s" : "1.6s";
    el.style.backgroundColor = "";
  };
  const layer = (
    <div
      className="absolute left-1/4 top-[-25%] flex"
      style={{
        transform:
          "translate(-40%, -10%) skewX(-48deg) skewY(14deg) scale(0.68)",
        width: cols * 64,
        height: rows * 32,
      }}
    >
      {Array.from({ length: cols }, (_, c) => (
        <div
          key={c}
          className="flex flex-col"
          style={{ borderLeft: `1px solid ${borderColor}` }}
        >
          {Array.from({ length: rows }, (_, r) => (
            <div
              key={r}
              data-box=""
              data-color={boxColor(r, c, colors)}
              onMouseEnter={enter}
              onMouseLeave={leave}
              className="h-8 w-16 transition-colors"
              style={{
                borderTop: `1px solid ${borderColor}`,
                borderRight: `1px solid ${borderColor}`,
              }}
            />
          ))}
        </div>
      ))}
    </div>
  );
  // 箱がホバーを受けるので、上に重ねた中身はクリックできる要素以外ポインターを素通りさせる
  return (
    <Shell
      reduced={reduced}
      className={className}
      style={style}
      layer={layer}
      layerInteractive
      contentClassName="pointer-events-none relative [&_a]:pointer-events-auto [&_button]:pointer-events-auto [&_input]:pointer-events-auto [&_select]:pointer-events-auto [&_textarea]:pointer-events-auto"
    >
      {children}
    </Shell>
  );
}

/* ------------------------------ BackgroundRippleEffect ------------------------------ */

export interface BackgroundRippleEffectProps {
  children?: ReactNode;
  className?: string;
  style?: CSSProperties;
  cellSize?: number;
  borderColor?: string;
  fillColor?: string;
  /** 波紋で光る色 */
  rippleColor?: string;
}

export function BackgroundRippleEffect({
  children,
  className,
  style,
  cellSize = 56,
  borderColor = "rgb(148 163 184 / 0.3)",
  fillColor = "transparent",
  rippleColor = "rgb(99 102 241 / 0.35)",
}: BackgroundRippleEffectProps) {
  const reduced = useReducedMotion();
  const [ref, [w, h]] = useSize<HTMLDivElement>([1200, 480]);
  const cols = Math.max(1, Math.ceil(w / cellSize));
  const rows = Math.max(1, Math.ceil(h / cellSize));
  const [ripple, setRipple] = useState<{
    origin: [number, number];
    key: number;
  } | null>(null);

  const onClick = (e: MouseEvent<HTMLDivElement>) => {
    if (isControl(e.target)) return;
    const [x, y] = relPoint(e);
    const cell = cellAt(x, y, cellSize, cols, rows);
    if (cell) setRipple((p) => ({ origin: cell, key: (p?.key ?? 0) + 1 }));
  };

  const layer = (
    <div
      className="absolute inset-0"
      style={{
        display: "grid",
        gridTemplateColumns: `repeat(${cols}, ${cellSize}px)`,
        gridAutoRows: cellSize,
      }}
    >
      <style>{`@keyframes brp-pulse{0%{background-color:var(--brp-fill)}30%{background-color:var(--brp-color)}100%{background-color:var(--brp-fill)}}`}</style>
      {Array.from({ length: rows * cols }, (_, i) => {
        const c = i % cols;
        const r = Math.floor(i / cols);
        const hit =
          ripple &&
          (reduced ? ripple.origin[0] === c && ripple.origin[1] === r : true);
        return (
          <div
            // 波紋ごとに key を変えて CSS アニメーションをやり直す
            key={`${i}-${ripple?.key ?? 0}`}
            data-ripple-cell=""
            data-ripple-delay={
              hit && ripple
                ? reduced
                  ? 0
                  : rippleDelay(c, r, ripple.origin)
                : undefined
            }
            style={
              {
                "--brp-fill": fillColor,
                "--brp-color": rippleColor,
                backgroundColor: fillColor,
                borderRight: `1px solid ${borderColor}`,
                borderBottom: `1px solid ${borderColor}`,
                ...(hit && ripple
                  ? reduced
                    ? { backgroundColor: rippleColor }
                    : {
                        animation: `brp-pulse 0.7s ease-out ${rippleDelay(c, r, ripple.origin)}ms both`,
                      }
                  : null),
              } as unknown as CSSProperties
            }
          />
        );
      })}
    </div>
  );
  return (
    <Shell
      rootRef={ref}
      reduced={reduced}
      className={className}
      style={style}
      layer={layer}
      handlers={{ onClick }}
    >
      {children}
    </Shell>
  );
}

/* ------------------------------ CubesGrid ------------------------------ */

export interface CubesGridProps {
  children?: ReactNode;
  className?: string;
  style?: CSSProperties;
  rows?: number;
  cols?: number;
  /** 立方体の幅（SVG 座標） */
  cube?: number;
  topColor?: string;
  leftColor?: string;
  rightColor?: string;
  /** 浮いた立方体の上面の色 */
  activeColor?: string;
  /** カーソルの影響が届く距離（SVG 座標） */
  radius?: number;
  maxLift?: number;
}

/** 等角投影での立方体の左上位置 */
export const isoPosition = (
  col: number,
  row: number,
  cube: number,
  rows: number,
) => ({ x: (col - row + rows - 1) * (cube / 2), y: (col + row) * (cube / 4) });

export function CubesGrid({
  children,
  className,
  style,
  rows = 10,
  cols = 10,
  cube = 48,
  topColor = "rgb(226 232 240)",
  leftColor = "rgb(148 163 184)",
  rightColor = "rgb(100 116 139)",
  activeColor = "rgb(129 140 248)",
  radius = 110,
  maxLift = 26,
}: CubesGridProps) {
  const reduced = useReducedMotion();
  const svgRef = useRef<SVGSVGElement>(null);
  const [pointer, setPointer] = useState<[number, number] | null>(null);
  const raf = useRef(0);
  useEffect(
    () => () => {
      if (raf.current && typeof cancelAnimationFrame === "function")
        cancelAnimationFrame(raf.current);
    },
    [],
  );

  const onPointerMove = (e: PointerEvent<HTMLDivElement>) => {
    const svg = svgRef.current;
    const ctm = svg?.getScreenCTM?.();
    if (
      !ctm ||
      typeof DOMPoint === "undefined" ||
      typeof requestAnimationFrame !== "function"
    )
      return;
    const p = new DOMPoint(e.clientX, e.clientY).matrixTransform(ctm.inverse());
    if (raf.current) cancelAnimationFrame(raf.current);
    raf.current = requestAnimationFrame(() => {
      raf.current = 0;
      setPointer([p.x, p.y]);
    });
  };

  const half = cube / 2;
  const q = cube / 4;
  const vbW = (cols + rows) * half;
  const vbH = (cols + rows) * q + half + maxLift;
  const cells: { c: number; r: number }[] = [];
  for (let s = 0; s < cols + rows - 1; s++)
    for (let r = 0; r < rows; r++)
      if (s - r >= 0 && s - r < cols) cells.push({ c: s - r, r });

  const layer = (
    <svg
      ref={svgRef}
      className="absolute inset-0 h-full w-full"
      viewBox={`0 ${-maxLift} ${vbW} ${vbH}`}
      preserveAspectRatio="xMidYMid slice"
    >
      {cells.map(({ c, r }) => {
        const { x, y } = isoPosition(c, r, cube, rows);
        const lift = pointer
          ? liftFor(
              Math.hypot(pointer[0] - (x + half), pointer[1] - (y + q)),
              radius,
              maxLift,
            )
          : 0;
        return (
          <g
            key={`${c}-${r}`}
            data-cube=""
            style={{
              transform: `translate(${x}px, ${y - lift}px)`,
              transition: reduced ? "none" : "transform 0.35s ease-out",
            }}
          >
            <polygon
              points={`${half},0 ${cube},${q} ${half},${half} 0,${q}`}
              fill={lift > 2 ? activeColor : topColor}
            />
            <polygon
              points={`0,${q} ${half},${half} ${half},${cube} 0,${q + half}`}
              fill={leftColor}
            />
            <polygon
              points={`${half},${half} ${cube},${q} ${cube},${q + half} ${half},${cube}`}
              fill={rightColor}
            />
          </g>
        );
      })}
    </svg>
  );
  return (
    <Shell
      reduced={reduced}
      className={className}
      style={style}
      layer={layer}
      handlers={{ onPointerMove, onPointerLeave: () => setPointer(null) }}
    >
      {children}
    </Shell>
  );
}
