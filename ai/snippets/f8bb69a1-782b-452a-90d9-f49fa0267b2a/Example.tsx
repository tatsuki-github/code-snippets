import { useState } from "react";
import { BottomSheet } from "./BottomSheet";

const options = ["配送で受け取る", "店舗で受け取る", "コンビニで受け取る"];

export default function Demo() {
  const [open, setOpen] = useState(false);
  const [choice, setChoice] = useState(options[0]);
  return (
    <div>
      <button type="button" onClick={() => setOpen(true)} className="rounded-md bg-blue-600 px-4 py-2 text-sm text-white">
        受け取り方法: {choice}
      </button>
      <BottomSheet
        open={open}
        onClose={() => setOpen(false)}
        title="受け取り方法"
        footer={
          <button type="button" onClick={() => setOpen(false)} className="w-full rounded-md bg-blue-600 py-2 text-sm text-white">
            決定
          </button>
        }
      >
        <div role="radiogroup" aria-label="受け取り方法" className="space-y-2">
          {options.map((o) => (
            <label key={o} className="flex items-center gap-3 rounded-lg border border-slate-200 p-3 text-sm">
              <input type="radio" name="receive" checked={choice === o} onChange={() => setChoice(o)} />
              {o}
            </label>
          ))}
        </div>
      </BottomSheet>
    </div>
  );
}
