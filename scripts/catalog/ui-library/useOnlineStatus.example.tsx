import { useOnlineStatus } from "./useOnlineStatus";

export default function Demo() {
  const { online, wasOffline } = useOnlineStatus();
  return (
    <div className="space-y-2 text-sm">
      {!online && (
        <p role="status" className="rounded bg-amber-100 px-3 py-2 text-amber-900">
          オフラインです。接続が戻るまで保存はできません。
        </p>
      )}
      {wasOffline && (
        <p role="status" className="rounded bg-emerald-100 px-3 py-2 text-emerald-900">
          接続が戻りました
        </p>
      )}
      <button type="button" disabled={!online} className="rounded bg-blue-600 px-4 py-2 text-white disabled:opacity-40">
        保存
      </button>
    </div>
  );
}
