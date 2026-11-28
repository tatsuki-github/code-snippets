import { ComicText } from "./ComicText";

export default function Demo() {
  return (
    <div className="flex max-w-2xl flex-wrap items-center gap-10 rounded-lg bg-sky-50 p-10">
      <ComicText as="h2" className="text-6xl">
        BOOM!
      </ComicText>
      <ComicText
        className="text-5xl"
        fill="#f472b6"
        dotColor="#be185d"
        tilt={4}
      >
        ドカーン
      </ComicText>
    </div>
  );
}
