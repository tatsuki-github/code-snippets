import { SparklesText } from "./SparklesText";

export default function Demo() {
  return (
    <div className="max-w-2xl space-y-6 rounded-lg bg-white p-8">
      <SparklesText as="h2" className="text-5xl text-slate-900">
        キラキラ
      </SparklesText>
      <p className="text-lg text-slate-700">
        今月の{" "}
        <SparklesText
          colors={["#38bdf8", "#22c55e"]}
          count={5}
          className="text-emerald-600"
        >
          MVP
        </SparklesText>{" "}
        は山田さんです
      </p>
    </div>
  );
}
