import { useRef, useState } from "react";
import { useBarcodeScanner } from "./useBarcodeScanner";

export default function Demo() {
  const video = useRef<HTMLVideoElement>(null);
  const [codes, setCodes] = useState<string[]>([]);
  const scanner = useBarcodeScanner({ onDetect: (value) => setCodes((c) => [value, ...c].slice(0, 5)) });
  if (!scanner.supported) return <p className="text-sm text-slate-500">このブラウザはカメラでのコード読み取りに対応していません。手入力に切り替えてください。</p>;
  return (
    <div className="space-y-2 text-sm">
      <video ref={video} className="w-full max-w-xs rounded-md bg-black" muted playsInline />
      <button className="rounded-md border border-slate-300 bg-white px-3 py-1.5" onClick={() => (scanner.scanning ? scanner.stop() : video.current && scanner.start(video.current))}>
        {scanner.scanning ? "読み取りを止める" : "読み取りを始める"}
      </button>
      {scanner.error && <p className="text-rose-600">カメラを開けませんでした: {scanner.error.message}</p>}
      <ul className="text-slate-700">{codes.map((c, i) => <li key={i}>{c}</li>)}</ul>
    </div>
  );
}
