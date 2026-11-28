import { KineticText } from "./KineticText";

export default function Demo() {
  return (
    <div className="max-w-2xl space-y-6 rounded-lg bg-white p-8 text-slate-900">
      <KineticText as="h2" className="cursor-default text-5xl">
        MOVE YOUR POINTER
      </KineticText>
      <KineticText
        as="p"
        mode="scale"
        maxScale={1.5}
        radius={80}
        className="cursor-default text-3xl text-indigo-600"
      >
        近づくと大きくなる文字
      </KineticText>
      <p className="text-sm text-slate-500">
        文字の上でマウスを動かしてください
      </p>
    </div>
  );
}
