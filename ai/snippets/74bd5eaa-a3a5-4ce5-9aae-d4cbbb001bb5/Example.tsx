import { MorphingText } from "./MorphingText";

export default function Demo() {
  return (
    <div className="max-w-2xl rounded-lg bg-white p-8">
      <MorphingText
        as="h2"
        className="text-5xl text-slate-900"
        texts={["企画", "設計", "開発", "運用"]}
      />
      <p className="mt-4 text-center text-sm text-slate-500">
        単語がにじみながら次の単語へ変わります
      </p>
    </div>
  );
}
