import { useState } from "react";
import { LoadingOverlay } from "./LoadingOverlay";

export default function Demo() {
  const [loading, setLoading] = useState(false);
  function reload() {
    setLoading(true);
    setTimeout(() => setLoading(false), 1500);
  }
  return (
    <div className="max-w-md space-y-3">
      <button type="button" onClick={reload} className="rounded-md bg-blue-600 px-3 py-1.5 text-sm text-white">
        再読み込み
      </button>
      <LoadingOverlay visible={loading} label="売上データを取得しています" className="rounded-lg border border-slate-200">
        <table className="w-full text-sm">
          <tbody>
            {["4月", "5月", "6月"].map((m, i) => (
              <tr key={m} className="border-b border-slate-100 last:border-0">
                <td className="px-3 py-2">{m}</td>
                <td className="px-3 py-2 text-right">¥{((i + 1) * 1234567).toLocaleString()}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </LoadingOverlay>
    </div>
  );
}
