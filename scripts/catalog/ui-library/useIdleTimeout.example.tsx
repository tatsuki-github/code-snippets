import { useState } from "react";
import { useIdleTimeout } from "./useIdleTimeout";

export default function Demo() {
  const [loggedOut, setLoggedOut] = useState(false);
  // 例として短く 30 秒で切れ、残り 10 秒で警告する（実際は 15〜30 分が目安）
  const { state, remaining, stay } = useIdleTimeout({ timeout: 30_000, warning: 10_000, onTimeout: () => setLoggedOut(true), enabled: !loggedOut });

  if (loggedOut) return <p className="text-sm">一定時間操作がなかったため、ログアウトしました。</p>;
  return (
    <div className="text-sm">
      <p>状態: {state}</p>
      {state === "warning" && (
        <div role="alertdialog" aria-labelledby="idle-title" className="mt-2 rounded border border-amber-300 bg-amber-50 p-3">
          <p id="idle-title" className="font-semibold">
            まもなくログアウトします（残り {remaining} 秒）
          </p>
          <button type="button" onClick={stay} className="mt-2 rounded bg-blue-600 px-3 py-1 text-white">
            作業を続ける
          </button>
        </div>
      )}
    </div>
  );
}
