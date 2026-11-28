import { useState } from "react";
import { Swap } from "./Swap";

function SpeakerIcon({ muted }: { muted: boolean }) {
  return (
    <svg
      viewBox="0 0 24 24"
      className="size-7"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d="M11 5L6 9H3v6h3l5 4V5z" />
      {muted ? (
        <path d="M16 9l5 6M21 9l-5 6" />
      ) : (
        <path d="M15.5 8.5a5 5 0 010 7M18.5 5.5a9 9 0 010 13" />
      )}
    </svg>
  );
}

export default function Demo() {
  const [muted, setMuted] = useState(false);
  const [night, setNight] = useState(false);

  return (
    <div className="flex flex-wrap items-center gap-6">
      <div className="flex flex-col items-center gap-1">
        <Swap
          aria-label="ミュート"
          on={muted}
          onChange={setMuted}
          onContent={<SpeakerIcon muted />}
          offContent={<SpeakerIcon muted={false} />}
          className="size-12 text-slate-700 hover:bg-slate-100"
        />
        <span className="text-xs text-slate-500">
          {muted ? "消音中" : "再生中"}
        </span>
      </div>
      <div className="flex flex-col items-center gap-1">
        <Swap
          aria-label="夜間モード"
          effect="flip"
          on={night}
          onChange={setNight}
          onContent={<span className="text-3xl">🌙</span>}
          offContent={<span className="text-3xl">☀️</span>}
          className="size-12 hover:bg-slate-100"
        />
        <span className="text-xs text-slate-500">{night ? "夜" : "昼"}</span>
      </div>
      <div className="flex flex-col items-center gap-1">
        <Swap
          aria-label="メニュー"
          effect="fade"
          onContent={<span className="text-2xl">✕</span>}
          offContent={<span className="text-2xl">☰</span>}
          className="size-12 text-slate-700 hover:bg-slate-100"
        />
        <span className="text-xs text-slate-500">フェード</span>
      </div>
    </div>
  );
}
