import { TextHoverEffect } from "./TextHoverEffect";

export default function Demo() {
  return (
    <div className="max-w-2xl space-y-4 rounded-lg bg-slate-950 p-6">
      <TextHoverEffect text="SAMPLE" />
      <TextHoverEffect text="ようこそ" />
      <p className="text-center text-sm text-slate-400">
        文字の上でマウスを動かすと、その周りに色が付きます
      </p>
    </div>
  );
}
