import { useIntersectionObserver } from "./useIntersectionObserver";

function FadeIn({ children }: { children: React.ReactNode }) {
  const { ref, isIntersecting } = useIntersectionObserver<HTMLDivElement>({ once: true, threshold: 0.3 });
  return (
    <div ref={ref} className={["rounded-lg border border-slate-200 p-6 transition-all duration-700 motion-reduce:transition-none", isIntersecting ? "translate-y-0 opacity-100" : "translate-y-4 opacity-0"].join(" ")}>
      {children}
    </div>
  );
}

export default function Demo() {
  const { ref, ratio } = useIntersectionObserver<HTMLDivElement>({ threshold: [0, 0.25, 0.5, 0.75, 1] });
  return (
    <div className="space-y-6">
      <div ref={ref} className="rounded-lg bg-blue-50 p-4 text-sm text-blue-900">
        この枠は {Math.round(ratio * 100)}% 見えています
      </div>
      {["機能 1", "機能 2", "機能 3"].map((t) => (
        <FadeIn key={t}>{t}</FadeIn>
      ))}
    </div>
  );
}
