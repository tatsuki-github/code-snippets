import { useRef, useState } from "react";
import { ClickAwayListener } from "./ClickAwayListener";

export default function Demo() {
  const [open, setOpen] = useState(false);
  const [count, setCount] = useState(0);
  const buttonRef = useRef<HTMLButtonElement>(null);
  return (
    <div className="relative inline-block text-sm text-slate-700">
      <button
        ref={buttonRef}
        type="button"
        aria-expanded={open}
        onClick={() => setOpen((v) => !v)}
        className="rounded-md border border-slate-300 px-3 py-1.5 hover:bg-slate-50"
      >
        並び替え ▾
      </button>
      {open && (
        <ClickAwayListener
          ignore={[buttonRef]}
          onClickAway={() => {
            setOpen(false);
            setCount((c) => c + 1);
          }}
        >
          <div className="absolute left-0 top-full z-10 mt-1 w-48 rounded-lg border border-slate-200 bg-white p-2 shadow-lg">
            <p className="px-2 py-1 text-xs text-slate-500">
              外側を押すと閉じます
            </p>
            {["新しい順", "古い順", "名前順"].map((label) => (
              <button
                key={label}
                type="button"
                onClick={() => setOpen(false)}
                className="block w-full rounded px-2 py-1 text-left hover:bg-slate-100"
              >
                {label}
              </button>
            ))}
          </div>
        </ClickAwayListener>
      )}
      <p className="mt-2 text-xs text-slate-500">
        外側クリックで閉じた回数: {count}
      </p>
    </div>
  );
}
