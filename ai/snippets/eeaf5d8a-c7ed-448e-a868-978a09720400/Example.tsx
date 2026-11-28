import { SpinningText } from "./SpinningText";

export default function Demo() {
  return (
    <div className="flex max-w-2xl flex-wrap items-center gap-10 rounded-lg bg-white p-8">
      <SpinningText
        className="text-sm font-semibold tracking-wider text-slate-800"
        center={
          <svg
            width="28"
            height="28"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
            aria-hidden="true"
          >
            <path d="M12 5v14M5 12l7 7 7-7" />
          </svg>
        }
      >
        {"スクロールして続きを見る・SCROLL・"}
      </SpinningText>
      <SpinningText
        radius={3}
        duration={8}
        reverse
        className="text-xs font-bold text-rose-600"
      >
        {"NEW・新登場・NEW・新登場・"}
      </SpinningText>
    </div>
  );
}
