import { IconCloud } from "./IconCloud";

const tech = [
  "React",
  "TypeScript",
  "Node.js",
  "Python",
  "Azure",
  "SQL",
  "Docker",
  "Git",
  "CSS",
  "HTML",
  "Vite",
  "Next.js",
  "Go",
  "Rust",
  "Swift",
  "Kotlin",
  "Bash",
  "YAML",
];
const colors = [
  "bg-sky-500",
  "bg-indigo-500",
  "bg-emerald-500",
  "bg-amber-500",
  "bg-rose-500",
  "bg-violet-500",
];

export default function Demo() {
  return (
    <div className="p-4">
      <IconCloud
        aria-label="使っている技術"
        items={tech.map((t, i) => ({
          label: t,
          icon: (
            <span
              className={[
                "flex h-full w-full items-center justify-center rounded-xl text-[10px] font-bold text-white",
                colors[i % colors.length],
              ].join(" ")}
            >
              {t.slice(0, 3)}
            </span>
          ),
        }))}
      />
      <p className="mt-2 text-center text-xs text-slate-500">
        ドラッグ、または矢印キーで回せます
      </p>
    </div>
  );
}
