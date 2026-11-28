/**
 * PixelImage — ピクセル化の画像表現（粗いモザイクから鮮明に・カーソルで歪むドット・カメラ映像のドット格子）
 *
 * 設計参考: Magic UI Pixel Image, Aceternity UI Pixelated Canvas, Aceternity UI Webcam Pixel Grid
 * - pixelate（ピクセル配列 → ブロック平均のモザイク）・sampleGrid・distortOffset・brightnessGrid は DOM 不要の純粋関数
 * - 画像は URL / data URI か、canvas に描く関数（draw）で渡す。getImageData は別オリジンだと失敗するので try/catch し、
 *   読めなければ PixelImage は通常の <img> を、ほかは「読み込めませんでした」を表示する
 * - canvas の取得と描画の開始は requestAnimationFrame の中。破棄時に rAF・タイマー・カメラのトラックを必ず止める
 * - WebcamPixelGrid はボタンを押したときだけ getUserMedia を呼ぶ。API が無い・拒否・カメラ無しはそれぞれ文言で知らせる
 * - prefers-reduced-motion では最初から鮮明に表示し、歪みを止め、カメラは間引いて描く
 */

import { PointerEvent, useEffect, useRef, useState } from "react";

/** 画像の指定: URL / data URI、または canvas に描く関数 */
export type PixelSource =
  | string
  | ((ctx: CanvasRenderingContext2D, width: number, height: number) => void);

/** ブロック（blockSize 四方）ごとの平均色で塗りつぶしたモザイク */
export function pixelate(
  data: Uint8ClampedArray,
  width: number,
  height: number,
  blockSize: number,
): Uint8ClampedArray {
  const out = new Uint8ClampedArray(data.length);
  const size = Math.max(1, Math.floor(blockSize));
  for (let by = 0; by < height; by += size) {
    for (let bx = 0; bx < width; bx += size) {
      const ex = Math.min(width, bx + size);
      const ey = Math.min(height, by + size);
      let r = 0;
      let g = 0;
      let b = 0;
      let a = 0;
      let n = 0;
      for (let y = by; y < ey; y++) {
        for (let x = bx; x < ex; x++) {
          const i = (y * width + x) * 4;
          r += data[i];
          g += data[i + 1];
          b += data[i + 2];
          a += data[i + 3];
          n++;
        }
      }
      const avg = [r / n, g / n, b / n, a / n];
      for (let y = by; y < ey; y++) {
        for (let x = bx; x < ex; x++) {
          const i = (y * width + x) * 4;
          out[i] = avg[0];
          out[i + 1] = avg[1];
          out[i + 2] = avg[2];
          out[i + 3] = avg[3];
        }
      }
    }
  }
  return out;
}

/** 粗い順のブロックサイズ（start から半分ずつ 1 まで） */
export function pixelSteps(start = 32): number[] {
  const steps: number[] = [];
  for (let s = Math.max(1, Math.floor(start)); s > 1; s = Math.floor(s / 2))
    steps.push(s);
  steps.push(1);
  return steps;
}

export interface GridCell {
  col: number;
  row: number;
  r: number;
  g: number;
  b: number;
  a: number;
}

/** cell 四方ごとの平均色の格子 */
export function sampleGrid(
  data: Uint8ClampedArray,
  width: number,
  height: number,
  cell: number,
): { cols: number; rows: number; cells: GridCell[] } {
  const size = Math.max(1, Math.floor(cell));
  const cols = Math.ceil(width / size);
  const rows = Math.ceil(height / size);
  const mosaic = pixelate(data, width, height, size);
  const cells: GridCell[] = [];
  for (let row = 0; row < rows; row++) {
    for (let col = 0; col < cols; col++) {
      const i =
        (Math.min(height - 1, row * size) * width +
          Math.min(width - 1, col * size)) *
        4;
      cells.push({
        col,
        row,
        r: mosaic[i],
        g: mosaic[i + 1],
        b: mosaic[i + 2],
        a: mosaic[i + 3],
      });
    }
  }
  return { cols, rows, cells };
}

/** カーソル (px, py) から半径 radius 内のセル中心を外へ押し出すずれ */
export function distortOffset(
  cx: number,
  cy: number,
  px: number,
  py: number,
  radius: number,
  strength: number,
): { dx: number; dy: number } {
  const dx = cx - px;
  const dy = cy - py;
  const d = Math.hypot(dx, dy);
  if (radius <= 0 || d >= radius) return { dx: 0, dy: 0 };
  if (d === 0) return { dx: 0, dy: -strength };
  const f = Math.pow(1 - d / radius, 2) * strength;
  return { dx: (dx / d) * f, dy: (dy / d) * f };
}

/** cols × rows の画像の各ピクセルの明るさ（0〜1） */
export function brightnessGrid(
  data: Uint8ClampedArray,
  cols: number,
  rows: number,
): number[] {
  const out: number[] = [];
  for (let i = 0; i < cols * rows; i++) {
    const j = i * 4;
    out.push(
      ((0.2126 * data[j] + 0.7152 * data[j + 1] + 0.0722 * data[j + 2]) / 255) *
        (data[j + 3] / 255),
    );
  }
  return out;
}

/** 映像の明るさからドットの半径（セルの半分を上限、min 未満は描かない） */
export function dotRadius(
  brightness: number,
  cell: number,
  min = 0.06,
): number {
  const b = Math.max(0, Math.min(1, brightness));
  return b < min ? 0 : (cell / 2) * (0.25 + 0.75 * b);
}

/** getUserMedia の失敗理由を状態に分ける */
export function cameraErrorStatus(
  error: unknown,
): "denied" | "notfound" | "error" {
  const name =
    error && typeof error === "object" && "name" in error
      ? String((error as { name: unknown }).name)
      : "";
  if (
    name === "NotAllowedError" ||
    name === "SecurityError" ||
    name === "PermissionDeniedError"
  )
    return "denied";
  if (
    name === "NotFoundError" ||
    name === "OverconstrainedError" ||
    name === "DevicesNotFoundError"
  )
    return "notfound";
  return "error";
}

/** 画像を width × height に cover で収めたときの切り出し範囲 */
export function coverRect(sw: number, sh: number, dw: number, dh: number) {
  const scale = Math.max(dw / sw, dh / sh);
  const w = dw / scale;
  const h = dh / scale;
  return { sx: (sw - w) / 2, sy: (sh - h) / 2, sw: w, sh: h };
}

/** 画像（または描画関数）から width × height のピクセルを読む。CORS などで読めなければ null */
function loadPixels(
  source: PixelSource,
  width: number,
  height: number,
): Promise<ImageData | null> {
  return new Promise((resolve) => {
    let ctx: CanvasRenderingContext2D | null = null;
    try {
      const c = document.createElement("canvas");
      c.width = width;
      c.height = height;
      ctx = c.getContext("2d", { willReadFrequently: true });
    } catch {
      ctx = null;
    }
    if (!ctx) return resolve(null);
    const c2 = ctx;
    const read = () => {
      try {
        resolve(c2.getImageData(0, 0, width, height));
      } catch {
        resolve(null);
      }
    };
    if (typeof source === "function") {
      try {
        source(c2, width, height);
      } catch {
        return resolve(null);
      }
      return read();
    }
    const img = new Image();
    if (/^https?:/i.test(source)) img.crossOrigin = "anonymous";
    img.onload = () => {
      try {
        const r = coverRect(
          img.naturalWidth || width,
          img.naturalHeight || height,
          width,
          height,
        );
        c2.drawImage(img, r.sx, r.sy, r.sw, r.sh, 0, 0, width, height);
      } catch {
        return resolve(null);
      }
      read();
    };
    img.onerror = () => resolve(null);
    img.src = source;
  });
}

function getContext(
  canvas: HTMLCanvasElement | null,
): CanvasRenderingContext2D | null {
  if (!canvas) return null;
  try {
    return canvas.getContext("2d");
  } catch {
    return null;
  }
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

/** ImageData を canvas へ拡大（補間なし）して描く */
function blit(
  canvas: HTMLCanvasElement,
  ctx: CanvasRenderingContext2D,
  data: Uint8ClampedArray,
  width: number,
  height: number,
) {
  const tmp = document.createElement("canvas");
  tmp.width = width;
  tmp.height = height;
  const t = getContext(tmp);
  if (!t) return;
  t.putImageData(
    new ImageData(new Uint8ClampedArray(data), width, height),
    0,
    0,
  );
  ctx.imageSmoothingEnabled = false;
  ctx.clearRect(0, 0, canvas.width, canvas.height);
  ctx.drawImage(tmp, 0, 0, canvas.width, canvas.height);
}

type LoadStatus = "loading" | "ready" | "failed";

export interface PixelImageProps {
  src: PixelSource;
  alt: string;
  width?: number;
  height?: number;
  /** 最初のブロックサイズ（px） */
  startBlock?: number;
  /** 1 段ごとの間隔（ms） */
  interval?: number;
  /** 最初は白黒で、鮮明になったら色を付ける */
  grayscale?: boolean;
  className?: string;
}

/** 粗いモザイクから段階的に鮮明になる画像 */
export function PixelImage({
  src,
  alt,
  width = 320,
  height = 200,
  startBlock = 32,
  interval = 160,
  grayscale = false,
  className = "",
}: PixelImageProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [status, setStatus] = useState<LoadStatus>("loading");
  const [done, setDone] = useState(false);
  const reduced = useReducedMotion();

  useEffect(() => {
    let cancelled = false;
    let raf = 0;
    let timer: ReturnType<typeof setTimeout> | undefined;
    setStatus("loading");
    setDone(false);
    raf = requestAnimationFrame(async () => {
      const canvas = canvasRef.current;
      const ctx = getContext(canvas);
      if (!canvas || !ctx) return;
      const pixels = await loadPixels(src, width, height);
      if (cancelled) return;
      if (!pixels) return setStatus("failed");
      setStatus("ready");
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      canvas.width = Math.round(width * dpr);
      canvas.height = Math.round(height * dpr);
      const steps = reduced ? [1] : pixelSteps(startBlock);
      let i = 0;
      const next = () => {
        if (cancelled) return;
        blit(
          canvas,
          ctx,
          pixelate(pixels.data, width, height, steps[i]),
          width,
          height,
        );
        i++;
        if (i < steps.length) timer = setTimeout(next, interval);
        else setDone(true);
      };
      next();
    });
    return () => {
      cancelled = true;
      cancelAnimationFrame(raf);
      if (timer) clearTimeout(timer);
    };
  }, [src, width, height, startBlock, interval, reduced]);

  if (status === "failed" && typeof src === "string") {
    return (
      <img
        src={src}
        alt={alt}
        width={width}
        height={height}
        className={["block object-cover", className].join(" ")}
      />
    );
  }
  return (
    <canvas
      ref={canvasRef}
      role="img"
      aria-label={alt}
      aria-busy={status === "loading" || undefined}
      data-motion={reduced ? "reduced" : "full"}
      data-done={done || undefined}
      className={["block bg-slate-200", className].join(" ")}
      style={{
        width,
        height,
        imageRendering: "pixelated",
        filter: grayscale && !done ? "grayscale(1)" : undefined,
        transition: reduced ? undefined : "filter 600ms ease",
      }}
    />
  );
}

export interface PixelatedCanvasProps {
  src: PixelSource;
  alt: string;
  width?: number;
  height?: number;
  /** ドット（セル）の大きさ（px） */
  cellSize?: number;
  /** ドットの形 */
  shape?: "square" | "circle";
  /** 歪みの届く半径（px） */
  radius?: number;
  /** 歪みの強さ（px） */
  strength?: number;
  background?: string;
  className?: string;
}

/** ピクセル化した画像。カーソルの周りのドットが押しのけられて歪む */
export function PixelatedCanvas({
  src,
  alt,
  width = 320,
  height = 200,
  cellSize = 8,
  shape = "square",
  radius = 70,
  strength = 14,
  background = "#0f172a",
  className = "",
}: PixelatedCanvasProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [status, setStatus] = useState<LoadStatus>("loading");
  const reduced = useReducedMotion();
  const pointer = useRef({ x: -9999, y: -9999, inside: false, amount: 0 });
  const wakeRef = useRef<(() => void) | null>(null);
  const reducedRef = useRef(reduced);
  reducedRef.current = reduced;

  useEffect(() => {
    let cancelled = false;
    let raf = 0;
    let grid: ReturnType<typeof sampleGrid> | null = null;
    let ctx: CanvasRenderingContext2D | null = null;
    let dpr = 1;

    const draw = () => {
      raf = 0;
      const canvas = canvasRef.current;
      if (!canvas || !ctx || !grid) return;
      const p = pointer.current;
      const target = p.inside && !reducedRef.current ? 1 : 0;
      p.amount += (target - p.amount) * 0.2;
      if (Math.abs(target - p.amount) < 0.01) p.amount = target;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.fillStyle = background;
      ctx.fillRect(0, 0, width, height);
      const s = cellSize;
      for (const c of grid.cells) {
        if (c.a < 8) continue;
        const cx = c.col * s + s / 2;
        const cy = c.row * s + s / 2;
        const off = p.amount
          ? distortOffset(cx, cy, p.x, p.y, radius, strength * p.amount)
          : { dx: 0, dy: 0 };
        ctx.fillStyle = `rgba(${c.r},${c.g},${c.b},${c.a / 255})`;
        const size = s * 0.86;
        if (shape === "circle") {
          ctx.beginPath();
          ctx.arc(cx + off.dx, cy + off.dy, size / 2, 0, Math.PI * 2);
          ctx.fill();
        } else {
          ctx.fillRect(
            cx + off.dx - size / 2,
            cy + off.dy - size / 2,
            size,
            size,
          );
        }
      }
      if (p.amount !== target || (p.inside && !reducedRef.current))
        raf = requestAnimationFrame(draw);
    };
    wakeRef.current = () => {
      if (!raf && grid) raf = requestAnimationFrame(draw);
    };

    setStatus("loading");
    raf = requestAnimationFrame(async () => {
      raf = 0;
      const canvas = canvasRef.current;
      ctx = getContext(canvas);
      if (!canvas || !ctx) return;
      const pixels = await loadPixels(src, width, height);
      if (cancelled) return;
      if (!pixels) return setStatus("failed");
      setStatus("ready");
      dpr = Math.min(window.devicePixelRatio || 1, 2);
      canvas.width = Math.round(width * dpr);
      canvas.height = Math.round(height * dpr);
      grid = sampleGrid(pixels.data, width, height, cellSize);
      draw();
    });
    return () => {
      cancelled = true;
      cancelAnimationFrame(raf);
      wakeRef.current = null;
    };
  }, [src, width, height, cellSize, shape, radius, strength, background]);

  const onMove = (e: PointerEvent<HTMLCanvasElement>) => {
    const r = e.currentTarget.getBoundingClientRect();
    pointer.current.x = ((e.clientX - r.left) / (r.width || 1)) * width;
    pointer.current.y = ((e.clientY - r.top) / (r.height || 1)) * height;
    pointer.current.inside = true;
    wakeRef.current?.();
  };

  return (
    <div
      className={["relative inline-block", className].join(" ")}
      style={{ width, height }}
      data-motion={reduced ? "reduced" : "full"}
    >
      <canvas
        ref={canvasRef}
        role="img"
        aria-label={alt}
        aria-busy={status === "loading" || undefined}
        onPointerMove={onMove}
        onPointerLeave={() => {
          pointer.current.inside = false;
          wakeRef.current?.();
        }}
        className="block h-full w-full"
        style={{ background }}
      />
      {status === "failed" && (
        <p className="absolute inset-0 flex items-center justify-center text-xs text-slate-300">
          画像を読み込めませんでした
        </p>
      )}
    </div>
  );
}

type CameraStatus =
  | "idle"
  | "starting"
  | "running"
  | "unsupported"
  | "denied"
  | "notfound"
  | "error";

const CAMERA_MESSAGES: Record<CameraStatus, string> = {
  idle: "ボタンを押すとカメラを使います（映像は送信されません）。",
  starting: "カメラを起動しています…",
  running: "カメラの映像をドットで表示しています。",
  unsupported: "このブラウザではカメラを使えません。",
  denied:
    "カメラの使用が許可されませんでした。ブラウザの設定から許可してください。",
  notfound: "カメラが見つかりませんでした。",
  error: "カメラを起動できませんでした。",
};

export interface WebcamPixelGridProps {
  /** 横のドット数 */
  cols?: number;
  /** 縦のドット数 */
  rows?: number;
  /** 1 ドットの大きさ（px） */
  cellSize?: number;
  dotColor?: string;
  background?: string;
  /** 鏡のように左右反転する */
  mirror?: boolean;
  className?: string;
}

/** ボタンで開始するカメラ映像のドット格子表示 */
export function WebcamPixelGrid({
  cols = 48,
  rows = 36,
  cellSize = 8,
  dotColor = "#22d3ee",
  background = "#020617",
  mirror = true,
  className = "",
}: WebcamPixelGridProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const videoRef = useRef<HTMLVideoElement>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const rafRef = useRef(0);
  const aliveRef = useRef(true);
  /** 開始・停止のたびに増やし、古い起動処理の結果を捨てる */
  const sessionRef = useRef(0);
  const [status, setStatus] = useState<CameraStatus>("idle");
  const reduced = useReducedMotion();
  const reducedRef = useRef(reduced);
  reducedRef.current = reduced;
  const width = cols * cellSize;
  const height = rows * cellSize;

  const stopStream = () => {
    sessionRef.current++;
    cancelAnimationFrame(rafRef.current);
    rafRef.current = 0;
    streamRef.current?.getTracks().forEach((t) => t.stop());
    streamRef.current = null;
    const v = videoRef.current;
    try {
      if (v) v.srcObject = null;
    } catch {
      // srcObject の無い環境では何もしない
    }
  };

  useEffect(() => {
    aliveRef.current = true;
    return () => {
      aliveRef.current = false;
      stopStream();
    };
  }, []);

  const loop = () => {
    const canvas = canvasRef.current;
    const video = videoRef.current;
    const ctx = getContext(canvas);
    const sample = document.createElement("canvas");
    sample.width = cols;
    sample.height = rows;
    const sctx = getContext(sample);
    if (!canvas || !video || !ctx || !sctx) return;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = Math.round(width * dpr);
    canvas.height = Math.round(height * dpr);
    let last = 0;
    const frame = (now: number) => {
      rafRef.current = requestAnimationFrame(frame);
      if (now - last < (reducedRef.current ? 250 : 33)) return;
      last = now;
      if (video.readyState < 2) return;
      try {
        sctx.save();
        if (mirror) {
          sctx.translate(cols, 0);
          sctx.scale(-1, 1);
        }
        const r = coverRect(
          video.videoWidth || cols,
          video.videoHeight || rows,
          cols,
          rows,
        );
        sctx.drawImage(video, r.sx, r.sy, r.sw, r.sh, 0, 0, cols, rows);
        sctx.restore();
        const b = brightnessGrid(
          sctx.getImageData(0, 0, cols, rows).data,
          cols,
          rows,
        );
        ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
        ctx.fillStyle = background;
        ctx.fillRect(0, 0, width, height);
        ctx.fillStyle = dotColor;
        for (let i = 0; i < b.length; i++) {
          const rad = dotRadius(b[i], cellSize);
          if (!rad) continue;
          ctx.beginPath();
          ctx.arc(
            (i % cols) * cellSize + cellSize / 2,
            Math.floor(i / cols) * cellSize + cellSize / 2,
            rad,
            0,
            Math.PI * 2,
          );
          ctx.fill();
        }
      } catch {
        // 読み取れないフレームは飛ばす
      }
    };
    rafRef.current = requestAnimationFrame(frame);
  };

  const start = async () => {
    const md =
      typeof navigator !== "undefined" ? navigator.mediaDevices : undefined;
    if (!md || typeof md.getUserMedia !== "function") {
      setStatus("unsupported");
      return;
    }
    setStatus("starting");
    const session = ++sessionRef.current;
    const current = () => aliveRef.current && sessionRef.current === session;
    try {
      const stream = await md.getUserMedia({
        video: { width: 320, height: 240, facingMode: "user" },
        audio: false,
      });
      if (!current()) {
        // 起動中に停止・破棄された
        stream.getTracks().forEach((t) => t.stop());
        return;
      }
      streamRef.current = stream;
      const v = videoRef.current;
      if (v) {
        try {
          v.srcObject = stream;
          await v.play();
        } catch {
          // 自動再生の制限などは無視（muted なので通常は再生できる）
        }
      }
      if (!current()) return;
      setStatus("running");
      loop();
    } catch (e) {
      if (current()) setStatus(cameraErrorStatus(e));
    }
  };

  const stop = () => {
    stopStream();
    setStatus("idle");
  };

  const running = status === "running" || status === "starting";

  return (
    <div
      className={["inline-flex flex-col gap-2", className].join(" ")}
      data-motion={reduced ? "reduced" : "full"}
      data-status={status}
    >
      <div
        className="relative overflow-hidden rounded-lg"
        style={{ width, height, background }}
      >
        <canvas
          ref={canvasRef}
          role="img"
          aria-label="カメラ映像のドット表示"
          className="block h-full w-full"
        />
        <video
          ref={videoRef}
          muted
          playsInline
          aria-hidden="true"
          className="hidden"
        />
        {status !== "running" && (
          <p
            aria-hidden="true"
            className="absolute inset-0 flex items-center justify-center p-4 text-center text-xs text-slate-500"
          >
            カメラの映像はここにドットで表示されます
          </p>
        )}
      </div>
      <div className="flex items-center gap-3">
        <button
          type="button"
          onClick={running ? stop : start}
          disabled={status === "unsupported"}
          className="rounded-md bg-slate-900 px-3 py-1.5 text-sm font-medium text-white disabled:opacity-50"
        >
          {running ? "カメラを停止" : "カメラを開始"}
        </button>
        <p role="status" className="text-xs text-slate-600">
          {CAMERA_MESSAGES[status]}
        </p>
      </div>
    </div>
  );
}
