import { useToggle } from "./useToggle";

export default function Demo() {
  const panel = useToggle(false);

  return (
    <div className="space-y-2">
      <button className="rounded-md border border-slate-300 bg-white px-3 py-1.5 text-sm hover:bg-slate-50" onClick={panel.toggle}>
        {panel.value ? "閉じる" : "開く"}
      </button>
      {panel.value && <div className="rounded-md bg-slate-100 p-3 text-sm text-slate-700">パネルの内容</div>}
    </div>
  );
}
