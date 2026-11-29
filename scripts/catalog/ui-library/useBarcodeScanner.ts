/**
 * useBarcodeScanner — カメラで QR コード・バーコードを読み取るフック（BarcodeDetector API + getUserMedia）
 *
 * 用途: 受付・在庫・入退室・ポイントカード・チケットの確認・ログイン用 QR の読み取り
 * - 未対応のブラウザでは supported=false（Safari など。その場合は ZXing 等のライブラリや手入力に切り替える）
 * - start(video) でカメラ（背面）を開いて読み取りを始め、stop() で止める。アンマウントでも必ず止める（カメラのランプが残らない）
 * - 同じコードが映り続けても、dedupeMs の間は 1 回だけ通知する
 * - カメラの許可が拒否された・カメラがないときは error に入る
 * - HTTPS（または localhost）でのみ動く
 */
import { useCallback, useEffect, useRef, useState } from "react";

type Detected = { rawValue: string; format: string };
type DetectorCtor = new (o?: { formats?: string[] }) => { detect: (source: HTMLVideoElement) => Promise<Detected[]> };

export function useBarcodeScanner(o: { onDetect: (value: string, format: string) => void; formats?: string[]; intervalMs?: number; dedupeMs?: number }) {
  const supported = typeof window !== "undefined" && "BarcodeDetector" in window && !!navigator.mediaDevices?.getUserMedia;
  const [scanning, setScanning] = useState(false);
  const [error, setError] = useState<Error | null>(null);
  const handler = useRef(o.onDetect);
  handler.current = o.onDetect;
  const state = useRef<{ stream: MediaStream | null; timer: ReturnType<typeof setInterval> | null; video: HTMLVideoElement | null }>({ stream: null, timer: null, video: null });

  const stop = useCallback(() => {
    const s = state.current;
    if (s.timer) clearInterval(s.timer);
    s.stream?.getTracks().forEach((t) => t.stop());
    if (s.video) s.video.srcObject = null;
    state.current = { stream: null, timer: null, video: null };
    setScanning(false);
  }, []);

  const start = useCallback(async (video: HTMLVideoElement) => {
    if (!supported || state.current.stream) return;
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: "environment" }, audio: false });
      video.srcObject = stream;
      await video.play();
      const Detector = (window as unknown as { BarcodeDetector: DetectorCtor }).BarcodeDetector;
      const detector = new Detector({ formats: o.formats ?? ["qr_code"] });
      const recent = new Map<string, number>();
      let busy = false;
      state.current = {
        stream, video,
        timer: setInterval(async () => {
          if (busy) return;
          busy = true;
          try {
            for (const code of await detector.detect(video)) {
              const now = Date.now();
              if (now - (recent.get(code.rawValue) ?? -Infinity) < (o.dedupeMs ?? 1500)) continue;
              recent.set(code.rawValue, now);
              handler.current(code.rawValue, code.format);
            }
          } catch { /* 1 フレームの失敗は無視して次を読む */ } finally { busy = false; }
        }, o.intervalMs ?? 200),
      };
      setError(null);
      setScanning(true);
    } catch (e) {
      stop(); // 途中まで開いたカメラがあれば閉じる
      setError(e instanceof Error ? e : new Error(String(e)));
    }
  }, [supported, stop, o.formats, o.intervalMs, o.dedupeMs]);

  useEffect(() => stop, [stop]);
  return { supported, scanning, error, start, stop };
}
