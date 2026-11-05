import { CopyButton } from "./CopyButton";

const COMMAND = "npm install react tailwindcss";

export default function Demo() {
  return (
    <div className="flex max-w-md items-center justify-between gap-3 rounded-lg bg-slate-900 px-4 py-3">
      <code className="truncate font-mono text-sm text-slate-100">{COMMAND}</code>
      <CopyButton text={COMMAND} />
    </div>
  );
}
