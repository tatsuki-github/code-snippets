import { useState } from "react";
import { Text3DFlip } from "./Text3DFlip";

export default function Demo() {
  const [active, setActive] = useState(false);
  return (
    <div className="max-w-2xl space-y-6 rounded-lg bg-white p-8 text-slate-900">
      <Text3DFlip
        as="h2"
        className="cursor-default text-5xl font-black"
        flipText="HELLO!"
      >
        HOVER!
      </Text3DFlip>
      <a
        href="#contact"
        onMouseEnter={() => setActive(true)}
        onMouseLeave={() => setActive(false)}
        onFocus={() => setActive(true)}
        onBlur={() => setActive(false)}
        className="inline-block rounded-md bg-slate-900 px-4 py-2 text-lg font-bold text-white focus:outline-none focus-visible:ring-2 focus-visible:ring-indigo-400"
      >
        <Text3DFlip
          flipped={active}
          flipText="今すぐ相談"
          backClassName="text-amber-300"
          direction="down"
        >
          お問い合わせ
        </Text3DFlip>
      </a>
    </div>
  );
}
