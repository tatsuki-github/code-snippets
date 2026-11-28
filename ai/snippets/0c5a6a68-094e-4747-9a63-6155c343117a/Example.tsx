import { LineShadowText } from "./LineShadowText";

export default function Demo() {
  return (
    <div className="max-w-2xl space-y-4 rounded-lg bg-white p-8">
      <h2 className="text-5xl font-black text-slate-900">
        仕事を{" "}
        <LineShadowText
          className="italic text-indigo-600"
          shadowColor="#4f46e5"
        >
          もっと速く
        </LineShadowText>
      </h2>
      <LineShadowText
        as="p"
        className="text-4xl text-slate-900"
        shadowColor="#f43f5e"
        offset={0.08}
      >
        SAMPLE
      </LineShadowText>
    </div>
  );
}
