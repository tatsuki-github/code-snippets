/**
 * useOnlineStatus — オンライン / オフラインを検知し、オフライン中の送信を止める・復帰を知らせる
 *
 * 設計参考: react-use useNetworkState, MDN Navigator.onLine
 * - useSyncExternalStore で online / offline イベントを購読（SSR では常にオンライン扱い）
 * - navigator.onLine は「ネットワークにつながっているか」しか分からない。probeUrl を渡すと、復帰時と
 *   interval ごとに HEAD リクエストで実際に届くかを確かめる（Wi-Fi はつながっているがインターネットに出られない場合）
 * - オフラインになった時刻 since と、オンラインに戻った瞬間を表す wasOffline を返す（「接続が戻りました」の表示用）
 */

import { useEffect, useState, useSyncExternalStore } from "react";

const subscribe = (cb: () => void) => {
  window.addEventListener("online", cb);
  window.addEventListener("offline", cb);
  return () => {
    window.removeEventListener("online", cb);
    window.removeEventListener("offline", cb);
  };
};

/** probeUrl に届くか。タイムアウトや失敗は false */
export async function probe(url: string, timeoutMs = 5000, fetcher: typeof fetch = fetch): Promise<boolean> {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), timeoutMs);
  try {
    const res = await fetcher(url, { method: "HEAD", cache: "no-store", signal: ctrl.signal });
    return res.ok || res.status < 500;
  } catch {
    return false;
  } finally {
    clearTimeout(timer);
  }
}

interface Options {
  /** 実際に届くかを確かめる URL（同一オリジンの軽いエンドポイント。例: /api/health） */
  probeUrl?: string;
  /** 確認の間隔（ms）。0 で定期確認しない */
  interval?: number;
  /** wasOffline を true にしておく時間（ms） */
  recoveredFor?: number;
}

export function useOnlineStatus({ probeUrl, interval = 30_000, recoveredFor = 4000 }: Options = {}) {
  const browserOnline = useSyncExternalStore(subscribe, () => navigator.onLine, () => true);
  const [reachable, setReachable] = useState(true);
  const [since, setSince] = useState<number | null>(null);
  const [wasOffline, setWasOffline] = useState(false);
  const online = browserOnline && reachable;

  // 実際に届くかの確認
  useEffect(() => {
    if (!probeUrl || !browserOnline) {
      setReachable(true);
      return;
    }
    let alive = true;
    const run = () => probe(probeUrl).then((ok) => alive && setReachable(ok));
    void run();
    const timer = interval > 0 ? setInterval(run, interval) : undefined;
    return () => {
      alive = false;
      clearInterval(timer);
    };
  }, [probeUrl, browserOnline, interval]);

  // オフラインになった時刻と、復帰直後の表示
  useEffect(() => {
    if (!online) {
      setSince((s) => s ?? Date.now());
      setWasOffline(false);
      return;
    }
    if (since === null) return;
    setSince(null);
    setWasOffline(true);
    const timer = setTimeout(() => setWasOffline(false), recoveredFor);
    return () => clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [online]);

  return { online, since, wasOffline };
}
