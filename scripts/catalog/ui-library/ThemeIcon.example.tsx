import { ThemeIcon, ThemeIconVariant } from "./ThemeIcon";

const Bolt = (
  <svg viewBox="0 0 24 24" fill="currentColor">
    <path d="M13 2 4 14h7l-1 8 9-12h-7l1-8z" />
  </svg>
);
const Shield = (
  <svg
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth="2"
    strokeLinejoin="round"
  >
    <path d="M12 3 4 6v6c0 5 3.5 8 8 9 4.5-1 8-4 8-9V6l-8-3z" />
  </svg>
);
const VARIANTS: ThemeIconVariant[] = [
  "filled",
  "light",
  "outline",
  "gradient",
  "white",
];

const FEATURES = [
  {
    icon: Bolt,
    color: "amber" as const,
    title: "高速",
    text: "画面の表示を待たせません。",
  },
  {
    icon: Shield,
    color: "emerald" as const,
    title: "安全",
    text: "通信はすべて暗号化されます。",
  },
];

export default function Demo() {
  return (
    <div className="space-y-6 rounded-xl bg-slate-50 p-5 text-sm text-slate-700">
      <div className="flex flex-wrap items-center gap-3">
        {VARIANTS.map((v) => (
          <ThemeIcon key={v} variant={v} size="lg">
            {Bolt}
          </ThemeIcon>
        ))}
        <ThemeIcon
          variant="gradient"
          gradient={{ from: "#f43f5e", to: "#f59e0b", deg: 135 }}
          size="xl"
          radius="full"
          label="おすすめ"
        >
          {Bolt}
        </ThemeIcon>
      </div>
      <ul className="grid gap-4 sm:grid-cols-2">
        {FEATURES.map((f) => (
          <li key={f.title} className="flex items-start gap-3">
            <ThemeIcon variant="light" color={f.color} radius="lg">
              {f.icon}
            </ThemeIcon>
            <div>
              <p className="font-semibold text-slate-900">{f.title}</p>
              <p className="text-slate-500">{f.text}</p>
            </div>
          </li>
        ))}
      </ul>
    </div>
  );
}
