import { useState } from "react";
import { FilterGroup } from "./FilterGroup";

const items = [
  { name: "useDebounce", lang: "ts" },
  { name: "Button.tsx", lang: "tsx" },
  { name: "retry.py", lang: "py" },
  { name: "deploy.sh", lang: "sh" },
  { name: "useForm", lang: "ts" },
];

const langs = [
  { value: "ts", label: "TypeScript" },
  { value: "tsx", label: "React" },
  { value: "py", label: "Python" },
  { value: "sh", label: "Shell" },
  { value: "go", label: "Go", disabled: true },
];

export default function Demo() {
  const [lang, setLang] = useState<string | null>(null);
  const shown = lang ? items.filter((i) => i.lang === lang) : items;

  return (
    <div className="max-w-md space-y-3">
      <FilterGroup
        aria-label="言語で絞り込み"
        options={langs}
        value={lang}
        onValueChange={setLang}
      />
      <ul className="divide-y divide-slate-100 rounded-lg border border-slate-200 bg-white text-sm">
        {shown.map((i) => (
          <li key={i.name} className="px-3 py-2 text-slate-700">
            {i.name}
          </li>
        ))}
      </ul>
      <p className="text-xs text-slate-500">{shown.length} 件</p>
    </div>
  );
}
