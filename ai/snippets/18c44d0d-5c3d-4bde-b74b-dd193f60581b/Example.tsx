import { Kbd } from "./Kbd";

export default function Demo() {
  return (
    <ul className="space-y-2 text-sm text-slate-700">
      <li className="flex items-center justify-between gap-8">
        コマンドパレット <Kbd keys={["Ctrl", "K"]} />
      </li>
      <li className="flex items-center justify-between gap-8">
        保存 <Kbd keys={["Ctrl", "S"]} />
      </li>
      <li className="flex items-center justify-between gap-8">
        閉じる <Kbd keys={["Esc"]} />
      </li>
    </ul>
  );
}
