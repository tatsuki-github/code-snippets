import { HoverCard } from "./HoverCard";

export default function Demo() {
  return (
    <p className="text-sm text-slate-700">
      作者は{" "}
      <HoverCard
        trigger={
          <a href="#" className="font-medium text-blue-600 underline" onClick={(e) => e.preventDefault()}>
            @tsuchiyama
          </a>
        }
      >
        <p className="font-semibold text-slate-900">土山 太郎</p>
        <p className="mt-1 text-slate-600">UI コンポーネントとスニペット集を管理しています。</p>
      </HoverCard>{" "}
      です。
    </p>
  );
}
