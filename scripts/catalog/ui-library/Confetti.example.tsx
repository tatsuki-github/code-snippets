import { useRef } from "react";
import {
  Confetti,
  ConfettiButton,
  ConfettiHandle,
  useConfetti,
} from "./Confetti";

export default function Demo() {
  const boxRef = useRef<ConfettiHandle>(null);
  const { fire } = useConfetti({ particleCount: 120, spread: 100 });

  return (
    <div className="max-w-2xl space-y-4">
      <div className="relative flex h-48 items-center justify-center overflow-hidden rounded-xl border border-slate-200 bg-white">
        <Confetti
          ref={boxRef}
          options={{ origin: { x: 0.5, y: 0.9 }, startVelocity: 12 }}
        />
        <button
          type="button"
          onClick={() => boxRef.current?.fire()}
          className="relative rounded-lg bg-slate-900 px-4 py-2 text-sm font-semibold text-white"
        >
          この枠の中で発射
        </button>
      </div>
      <div className="flex flex-wrap gap-3">
        <ConfettiButton
          className="rounded-lg bg-pink-500 px-4 py-2 text-sm font-semibold text-white"
          options={{ spread: 60, particleCount: 60 }}
        >
          ボタンの位置から
        </ConfettiButton>
        <button
          type="button"
          onClick={() => fire({ origin: { x: 0.5, y: 0.7 } })}
          className="rounded-lg border border-slate-300 px-4 py-2 text-sm"
        >
          画面全体に（useConfetti）
        </button>
      </div>
    </div>
  );
}
