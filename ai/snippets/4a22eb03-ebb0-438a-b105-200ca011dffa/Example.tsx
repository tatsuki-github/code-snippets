import { useState } from "react";
import {
  AlphaSlider,
  CHECKER,
  ColorArea,
  HueSlider,
  Hsv,
  hexToHsv,
  hsvToHex,
} from "./ColorArea";

export default function Demo() {
  const [hsv, setHsv] = useState<Hsv>({ h: 210, s: 70, v: 85 });
  const [alpha, setAlpha] = useState(100);
  const [text, setText] = useState(hsvToHex({ h: 210, s: 70, v: 85 }));
  const hex = hsvToHex(hsv);
  const withAlpha = hsvToHex(hsv, alpha / 100);

  const update = (next: Hsv) => {
    setHsv(next);
    setText(hsvToHex(next));
  };

  return (
    <div className="flex w-[240px] flex-col gap-3">
      <ColorArea value={hsv} onChange={update} size={240} />
      <HueSlider value={hsv.h} onChange={(h) => update({ ...hsv, h })} />
      <AlphaSlider value={alpha} onChange={setAlpha} color={hex} />
      <div className="flex items-center gap-2">
        <span
          aria-hidden="true"
          className="size-9 shrink-0 overflow-hidden rounded-md border border-slate-200"
          style={CHECKER}
        >
          <span
            className="block size-full"
            style={{ backgroundColor: withAlpha }}
          />
        </span>
        <label className="flex flex-1 flex-col text-xs text-slate-500">
          HEX
          <input
            value={text}
            onChange={(e) => {
              setText(e.target.value);
              const next = hexToHsv(e.target.value);
              if (next) setHsv(next);
            }}
            className="rounded-md border border-slate-300 px-2 py-1 font-mono text-sm text-slate-800"
          />
        </label>
        <span className="text-xs tabular-nums text-slate-500">{alpha}%</span>
      </div>
    </div>
  );
}
