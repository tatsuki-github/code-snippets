import { useState } from "react";
import { QRCode } from "./QRCode";

export default function Demo() {
  const [url, setUrl] = useState("https://example.com/reserve/20261125");
  const [expired, setExpired] = useState(true);
  return (
    <div className="flex flex-wrap items-start gap-8">
      <div className="space-y-2">
        <input aria-label="QR コードにする文字列" value={url} onChange={(e) => setUrl(e.target.value)} className="w-72 rounded-md border border-slate-300 px-3 py-1.5 text-sm" />
        <QRCode value={url} downloadName="reserve-qr" />
      </div>
      <QRCode value="https://example.com/login?token=abc" size={140} logo={<span className="text-xs font-bold text-blue-700">LOGO</span>} />
      <QRCode value="https://example.com/login?token=xyz" size={140} status={expired ? "expired" : "active"} onRefresh={() => setExpired(false)} />
    </div>
  );
}
