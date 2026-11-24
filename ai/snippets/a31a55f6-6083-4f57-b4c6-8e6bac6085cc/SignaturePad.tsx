/**
 * SignaturePad — 手書きサイン（受領・同意・点検記録の署名）
 *
 * 設計参考: signature_pad（szimek）, 宅配アプリの受領サイン
 * - Pointer Events でマウス・タッチ・ペンに対応。描画中はページがスクロールしない（touch-action: none）
 * - 線は点列（ストローク）として保持し、高 DPI（devicePixelRatio）とリサイズに合わせて描き直す。取り消し（1 画ずつ）とクリア
 * - 書き終わるたびに onChange(strokes)。画像が必要なときは ref の toDataURL()（PNG・余白込み）を使う
 * - 手書きできない利用者のために、代替手段（氏名の入力など）を画面側で用意すること
 */

import { forwardRef, PointerEvent, useCallback, useEffect, useImperativeHandle, useRef, useState } from "react";

export type Point = { x: number; y: number };
export type Stroke = Point[];

export interface SignaturePadHandle {
  clear: () => void;
  undo: () => void;
  isEmpty: () => boolean;
  /** 白背景の PNG を data URL で返す（空なら null） */
  toDataURL: () => string | null;
}

interface SignaturePadProps {
  onChange?: (strokes: Stroke[]) => void;
  label?: string;
  height?: number;
  penColor?: string;
  penWidth?: number;
  className?: string;
}

/** 点列を、中点を通る二次ベジェ曲線で滑らかに描く */
export function drawStrokes(ctx: CanvasRenderingContext2D, strokes: Stroke[], color: string, width: number) {
  ctx.strokeStyle = color;
  ctx.fillStyle = color;
  ctx.lineWidth = width;
  ctx.lineCap = "round";
  ctx.lineJoin = "round";
  for (const s of strokes) {
    if (s.length === 1) {
      ctx.beginPath();
      ctx.arc(s[0]!.x, s[0]!.y, width / 2, 0, Math.PI * 2);
      ctx.fill();
      continue;
    }
    ctx.beginPath();
    ctx.moveTo(s[0]!.x, s[0]!.y);
    for (let i = 1; i < s.length - 1; i++) {
      const mid = { x: (s[i]!.x + s[i + 1]!.x) / 2, y: (s[i]!.y + s[i + 1]!.y) / 2 };
      ctx.quadraticCurveTo(s[i]!.x, s[i]!.y, mid.x, mid.y);
    }
    const last = s[s.length - 1]!;
    ctx.lineTo(last.x, last.y);
    ctx.stroke();
  }
}

export const SignaturePad = forwardRef<SignaturePadHandle, SignaturePadProps>(function SignaturePad({ onChange, label = "署名欄", height = 180, penColor = "#0f172a", penWidth = 2.5, className = "" }, ref) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const strokes = useRef<Stroke[]>([]);
  const drawing = useRef<Stroke | null>(null);
  const [empty, setEmpty] = useState(true);

  // jsdom など canvas の無い環境では getContext が null / 例外になるので、描画は失敗しても無視する
  const ctxOf = () => {
    try {
      return canvasRef.current?.getContext("2d") ?? null;
    } catch {
      return null;
    }
  };

  const redraw = useCallback(() => {
    const canvas = canvasRef.current;
    const ctx = ctxOf();
    if (!canvas || !ctx) return;
    const ratio = window.devicePixelRatio || 1;
    ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    drawStrokes(ctx, drawing.current ? [...strokes.current, drawing.current] : strokes.current, penColor, penWidth);
  }, [penColor, penWidth]);

  // 表示サイズ × devicePixelRatio に canvas の解像度を合わせる（座標は CSS ピクセルで保持）
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const fit = () => {
      const ratio = window.devicePixelRatio || 1;
      const rect = canvas.getBoundingClientRect();
      canvas.width = Math.max(1, Math.round(rect.width * ratio));
      canvas.height = Math.max(1, Math.round(rect.height * ratio));
      // 解像度を変えると canvas は消えるので、線があるときだけ描き直す（空のときは getContext を呼ばない）
      if (strokes.current.length) redraw();
    };
    fit();
    if (typeof ResizeObserver === "undefined") return;
    const ro = new ResizeObserver(fit);
    ro.observe(canvas);
    return () => ro.disconnect();
  }, [redraw]);

  const changed = () => {
    setEmpty(strokes.current.length === 0);
    onChange?.(strokes.current.map((s) => [...s]));
  };

  useImperativeHandle(ref, () => ({
    clear: () => {
      strokes.current = [];
      redraw();
      changed();
    },
    undo: () => {
      strokes.current = strokes.current.slice(0, -1);
      redraw();
      changed();
    },
    isEmpty: () => strokes.current.length === 0,
    toDataURL: () => {
      const canvas = canvasRef.current;
      if (!canvas || strokes.current.length === 0) return null;
      const out = document.createElement("canvas");
      out.width = canvas.width;
      out.height = canvas.height;
      const ctx = out.getContext("2d");
      if (!ctx) return null;
      ctx.fillStyle = "#ffffff";
      ctx.fillRect(0, 0, out.width, out.height);
      ctx.drawImage(canvas, 0, 0);
      return out.toDataURL("image/png");
    },
  }));

  const point = (e: PointerEvent<HTMLCanvasElement>): Point => {
    const rect = e.currentTarget.getBoundingClientRect();
    return { x: Math.round((e.clientX - rect.left) * 10) / 10, y: Math.round((e.clientY - rect.top) * 10) / 10 };
  };

  const onDown = (e: PointerEvent<HTMLCanvasElement>) => {
    if (e.button !== 0) return;
    e.currentTarget.setPointerCapture?.(e.pointerId);
    drawing.current = [point(e)];
    redraw();
  };
  const onMove = (e: PointerEvent<HTMLCanvasElement>) => {
    if (!drawing.current) return;
    drawing.current.push(point(e));
    redraw();
  };
  const onUp = () => {
    if (!drawing.current) return;
    strokes.current = [...strokes.current, drawing.current];
    drawing.current = null;
    redraw();
    changed();
  };

  return (
    <div className={className}>
      <div className="relative rounded-md border border-slate-300 bg-white">
        <canvas
          ref={canvasRef}
          role="img"
          aria-label={empty ? `${label}（未記入）` : `${label}（記入済み）`}
          onPointerDown={onDown}
          onPointerMove={onMove}
          onPointerUp={onUp}
          onPointerCancel={onUp}
          style={{ height, touchAction: "none" }}
          className="block w-full cursor-crosshair"
        />
        {empty && <span className="pointer-events-none absolute inset-x-0 bottom-6 mx-6 border-b border-dashed border-slate-300 text-center text-xs text-slate-400">ここにサインしてください</span>}
      </div>
    </div>
  );
});
