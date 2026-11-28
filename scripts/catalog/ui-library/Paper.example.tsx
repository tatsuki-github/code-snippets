import { Paper, PaperShadow } from "./Paper";

const LEVELS: PaperShadow[] = ["none", "xs", "sm", "md", "lg", "xl"];

export default function Demo() {
  return (
    <div className="space-y-6 rounded-xl bg-slate-100 p-5 text-sm">
      <div className="grid grid-cols-3 gap-4 sm:grid-cols-6">
        {LEVELS.map((s) => (
          <Paper key={s} shadow={s} padding="sm" className="text-center">
            {s}
          </Paper>
        ))}
      </div>
      <div className="grid gap-4 sm:grid-cols-3">
        <Paper
          as="section"
          variant="outlined"
          radius="lg"
          aria-labelledby="paper-demo-1"
        >
          <h3 id="paper-demo-1" className="font-semibold">
            枠線のみ
          </h3>
          <p className="mt-1 text-slate-500">variant="outlined"</p>
        </Paper>
        <Paper shadow="md" withBorder radius="lg">
          <p className="font-semibold">影 ＋ 枠線</p>
          <p className="mt-1 text-slate-500">withBorder</p>
        </Paper>
        <Paper shadow={8} tone="tinted" radius="xl" padding="lg">
          <p className="font-semibold">elevation 8</p>
          <p className="mt-1 opacity-70">MUI 風の数値も使えます</p>
        </Paper>
      </div>
    </div>
  );
}
