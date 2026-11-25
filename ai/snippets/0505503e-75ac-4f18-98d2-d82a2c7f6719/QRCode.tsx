/**
 * QRCode — 文字列から QR コードを描く React 部品（ライブラリ不要。会員証・受付票・決済案内・URL 共有）
 *
 * 設計参考: Ant Design QRCode, Chakra UI QrCode
 * - 符号化は同梱の qrEncode.ts（biz-library の qrCode.ts と同じ内容。QRCode.tsx と大文字小文字だけ違う名前を避けた。型番 1〜40・誤り訂正 L/M/Q/H・マスク自動選択）。SVG で描くので拡大しても崩れない
 * - 中央にロゴを重ねられる（logo）。ロゴで隠れる分を補うため、ロゴ付きは誤り訂正を自動で H にする
 * - status="expired" / "loading" で上に覆いを出し、onRefresh で「再読み込み」ボタン（有効期限付きのログイン QR など）
 * - 入りきらない長さの文字列は例外にせず、枠の中に理由を表示する
 * - 読み上げには「QR コード: <内容>」を伝える（label で上書きできる）。download で PNG ではなく SVG を保存
 */

import { ReactNode, useMemo } from "react";
import { encodeQr, QrError, type EccLevel } from "./qrEncode";

interface QRCodeProps {
  value: string;
  size?: number;
  ecc?: EccLevel;
  /** 周囲の白い余白（マス数）。規格は 4 以上 */
  margin?: number;
  color?: string;
  background?: string;
  logo?: ReactNode;
  status?: "active" | "loading" | "expired";
  onRefresh?: () => void;
  label?: string;
  /** 指定すると「SVG を保存」ボタンを出し、このファイル名で保存する */
  downloadName?: string;
  className?: string;
}

/** 黒マスを横に連続した矩形にまとめた SVG path */
export function modulesToPath(modules: boolean[][], margin: number): string {
  let d = "";
  modules.forEach((row, y) => {
    for (let x = 0; x < row.length; x++) {
      if (!row[x]) continue;
      let end = x;
      while (end + 1 < row.length && row[end + 1]) end++;
      d += `M${x + margin} ${y + margin}h${end - x + 1}v1h-${end - x + 1}z`;
      x = end;
    }
  });
  return d;
}

export function QRCode({ value, size = 160, ecc = "M", margin = 4, color = "#000000", background = "#ffffff", logo, status = "active", onRefresh, label, downloadName, className = "" }: QRCodeProps) {
  const result = useMemo(() => {
    try {
      const qr = encodeQr(value, { ecc: logo ? "H" : ecc });
      return { qr, path: modulesToPath(qr.modules, margin), total: qr.size + margin * 2 };
    } catch (e) {
      return { error: e instanceof QrError ? e.message : "QR コードを作成できません" };
    }
  }, [value, ecc, logo, margin]);

  const name = label ?? `QR コード: ${value}`;

  function download() {
    if (!("path" in result)) return;
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${result.total} ${result.total}" width="${size}" height="${size}" shape-rendering="crispEdges"><rect width="100%" height="100%" fill="${background}"/><path d="${result.path}" fill="${color}"/></svg>`;
    const url = URL.createObjectURL(new Blob([svg], { type: "image/svg+xml" }));
    const a = document.createElement("a");
    a.href = url;
    a.download = downloadName!.endsWith(".svg") ? downloadName! : `${downloadName}.svg`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 0);
  }

  return (
    <div className={["flex w-fit flex-col items-center gap-2", className].join(" ")}>
      <div className="relative overflow-hidden rounded-md border border-slate-200" style={{ width: size, height: size, background }}>
        {"error" in result ? (
          <p role="img" aria-label={name} className="flex h-full items-center justify-center p-3 text-center text-xs text-red-600">
            {result.error}
          </p>
        ) : (
          <svg role="img" aria-label={name} viewBox={`0 0 ${result.total} ${result.total}`} width={size} height={size} shapeRendering="crispEdges">
            <rect width={result.total} height={result.total} fill={background} />
            <path d={result.path} fill={color} />
          </svg>
        )}
        {logo && !("error" in result) && (
          <span aria-hidden className="absolute left-1/2 top-1/2 flex -translate-x-1/2 -translate-y-1/2 items-center justify-center rounded bg-white p-1" style={{ width: size * 0.22, height: size * 0.22 }}>
            {logo}
          </span>
        )}
        {status !== "active" && (
          <div className="absolute inset-0 flex flex-col items-center justify-center gap-2 bg-white/90 px-2 text-center text-xs text-slate-700" role="status">
            {status === "loading" ? (
              <>
                <span aria-hidden className="h-6 w-6 animate-spin rounded-full border-2 border-slate-300 border-t-blue-600" />
                読み込み中
              </>
            ) : (
              <>
                有効期限が切れました
                {onRefresh && (
                  <button type="button" onClick={onRefresh} className="rounded bg-blue-600 px-3 py-1 text-xs text-white">
                    再読み込み
                  </button>
                )}
              </>
            )}
          </div>
        )}
      </div>
      {downloadName && !("error" in result) && (
        <button type="button" onClick={download} className="text-xs text-blue-700 hover:underline">
          SVG を保存
        </button>
      )}
    </div>
  );
}
