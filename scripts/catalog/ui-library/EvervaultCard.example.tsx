import { EvervaultCard } from "./EvervaultCard";

export default function Demo() {
  return (
    <div className="p-6">
      <EvervaultCard text="鍵">
        <p className="text-sm text-slate-300">通信はすべて暗号化されます</p>
        <a
          href="#security"
          className="text-sm text-emerald-300 underline focus:outline-none focus-visible:ring-2 focus-visible:ring-emerald-400"
        >
          セキュリティについて
        </a>
      </EvervaultCard>
    </div>
  );
}
