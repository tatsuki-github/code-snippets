import { GlyphMatrix } from "./GlyphMatrix";

export default function Demo() {
  return (
    <div className="max-w-3xl space-y-4">
      <GlyphMatrix
        text="DEV"
        label="DEV のロゴ"
        glyphs="binary"
        cellSize={10}
        className="h-40 rounded-xl"
      />
      <GlyphMatrix
        glyphs="katakana"
        color="#0e7490"
        cellSize={16}
        background="#0f172a"
        className="flex h-36 items-center justify-center rounded-xl"
      >
        <p className="rounded bg-slate-950/80 px-4 py-2 text-lg font-bold text-cyan-100">
          サンプル株式会社 開発者ブログ
        </p>
      </GlyphMatrix>
    </div>
  );
}
