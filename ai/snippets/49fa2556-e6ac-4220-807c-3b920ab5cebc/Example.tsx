import { Spinner } from "./Spinner";

export default function Demo() {
  return (
    <div className="flex items-center gap-6">
      <Spinner size="xs" />
      <Spinner size="sm" />
      <Spinner size="md" className="text-emerald-600" />
      <Spinner size="lg" className="text-slate-500" />
      <span className="inline-flex items-center gap-2 text-sm text-slate-600">
        <Spinner size="sm" /> 保存しています…
      </span>
    </div>
  );
}
