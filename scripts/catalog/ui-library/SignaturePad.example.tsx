import { useRef, useState } from "react";
import { SignaturePad, type SignaturePadHandle } from "./SignaturePad";

export default function Demo() {
  const pad = useRef<SignaturePadHandle>(null);
  const [count, setCount] = useState(0);
  const [image, setImage] = useState<string | null>(null);
  return (
    <div className="max-w-md space-y-2">
      <SignaturePad ref={pad} label="受領者の署名" onChange={(s) => setCount(s.length)} />
      <div className="flex gap-2 text-sm">
        <button type="button" className="rounded border px-3 py-1" onClick={() => pad.current?.undo()} disabled={count === 0}>
          1 画戻す
        </button>
        <button type="button" className="rounded border px-3 py-1" onClick={() => pad.current?.clear()} disabled={count === 0}>
          クリア
        </button>
        <button type="button" className="rounded bg-blue-600 px-3 py-1 text-white disabled:opacity-40" onClick={() => setImage(pad.current?.toDataURL() ?? null)} disabled={count === 0}>
          確定
        </button>
      </div>
      {image && <img src={image} alt="確定した署名" className="h-20 rounded border" />}
    </div>
  );
}
