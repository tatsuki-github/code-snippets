/**
 * useScreenRecorder — 画面・ウィンドウ・タブを録画するフック（getDisplayMedia + MediaRecorder）
 *
 * 用途: 不具合の再現動画・操作手順の録画・サポート用の画面共有の記録・デモ動画
 * - start() で共有する画面をブラウザが選ばせ、録画を始める。stop() で止めて、動画の Blob と再生用の URL を返す
 * - ブラウザの「共有を停止」ボタンで止められても、そこまでの録画を残す
 * - maxDurationMs を過ぎたら自動で止める（録画のしっぱなしを防ぐ）
 * - 再生用の URL は reset とアンマウントで解放する。未対応のブラウザ（多くのスマートフォン）では supported=false
 * - 録画した動画をサーバーへ送る前に、利用者に内容を確認させること（画面に個人情報が映っていることがある）
 */
import { useCallback, useEffect, useRef, useState } from "react";

export type RecorderStatus = "idle" | "recording" | "stopped";

const MIME_CANDIDATES = ["video/webm;codecs=vp9", "video/webm;codecs=vp8", "video/webm", "video/mp4"];

export function useScreenRecorder(o: { audio?: boolean; maxDurationMs?: number } = {}) {
  const supported = typeof window !== "undefined" && typeof MediaRecorder !== "undefined" && !!navigator.mediaDevices?.getDisplayMedia;
  const [status, setStatus] = useState<RecorderStatus>("idle");
  const [blob, setBlob] = useState<Blob | null>(null);
  const [url, setUrl] = useState<string | null>(null);
  const [error, setError] = useState<Error | null>(null);
  const live = useRef<{ recorder: MediaRecorder; stream: MediaStream; timer: ReturnType<typeof setTimeout> | null } | null>(null);
  const urlRef = useRef<string | null>(null);

  const release = useCallback(() => { if (urlRef.current) URL.revokeObjectURL(urlRef.current); urlRef.current = null; }, []);

  const stop = useCallback(() => {
    const l = live.current;
    if (l && l.recorder.state !== "inactive") l.recorder.stop();
  }, []);

  const start = useCallback(async () => {
    if (!supported || live.current) return;
    release();
    setBlob(null); setUrl(null); setError(null);
    try {
      const stream = await navigator.mediaDevices.getDisplayMedia({ video: true, audio: o.audio ?? false });
      const mimeType = MIME_CANDIDATES.find((m) => MediaRecorder.isTypeSupported?.(m));
      const recorder = new MediaRecorder(stream, mimeType ? { mimeType } : undefined);
      const chunks: BlobPart[] = [];
      recorder.ondataavailable = (e) => { if (e.data.size) chunks.push(e.data); };
      recorder.onstop = () => {
        const l = live.current;
        if (l?.timer) clearTimeout(l.timer);
        stream.getTracks().forEach((t) => t.stop());
        live.current = null;
        const recorded = new Blob(chunks, { type: recorder.mimeType || mimeType || "video/webm" });
        urlRef.current = URL.createObjectURL(recorded);
        setBlob(recorded); setUrl(urlRef.current); setStatus("stopped");
      };
      stream.getVideoTracks()[0]?.addEventListener("ended", stop); // ブラウザの「共有を停止」
      live.current = { recorder, stream, timer: o.maxDurationMs ? setTimeout(stop, o.maxDurationMs) : null };
      recorder.start();
      setStatus("recording");
    } catch (e) {
      setError(e instanceof Error ? e : new Error(String(e))); // 共有の選択を取り消した・許可されなかった
      setStatus("idle");
    }
  }, [supported, o.audio, o.maxDurationMs, release, stop]);

  const reset = useCallback(() => { release(); setBlob(null); setUrl(null); setError(null); setStatus("idle"); }, [release]);

  useEffect(() => () => {
    const l = live.current;
    if (l) { l.recorder.ondataavailable = null; l.recorder.onstop = null; if (l.timer) clearTimeout(l.timer); if (l.recorder.state !== "inactive") l.recorder.stop(); l.stream.getTracks().forEach((t) => t.stop()); live.current = null; }
    release();
  }, [release]);

  return { supported, status, blob, url, error, start, stop, reset };
}
