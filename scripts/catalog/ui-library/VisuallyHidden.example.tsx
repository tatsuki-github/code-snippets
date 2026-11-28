import { AccessibleIcon, VisuallyHidden } from "./VisuallyHidden";

const GearIcon = (
  <svg
    viewBox="0 0 24 24"
    width="20"
    height="20"
    fill="none"
    stroke="currentColor"
    strokeWidth="2"
  >
    <circle cx="12" cy="12" r="3" />
    <path d="M12 2v3M12 19v3M2 12h3M19 12h3M4.9 4.9l2.1 2.1M17 17l2.1 2.1M4.9 19.1 7 17M17 7l2.1-2.1" />
  </svg>
);

export default function Demo() {
  return (
    <div className="space-y-4 text-sm text-slate-700">
      <div className="flex items-center gap-3">
        <button
          type="button"
          className="inline-flex size-10 items-center justify-center rounded-md border border-slate-300 hover:bg-slate-50"
        >
          <AccessibleIcon label="設定を開く">{GearIcon}</AccessibleIcon>
        </button>
        <span>← アイコンだけのボタン（読み上げでは「設定を開く」）</span>
      </div>
      <p>
        在庫は残り 3 点です
        <VisuallyHidden>（2026 年 11 月 28 日 10 時時点）</VisuallyHidden>
      </p>
      <VisuallyHidden
        as="a"
        href="#vh-demo-end"
        focusable
        className="inline-block rounded bg-slate-900 px-3 py-1 text-white"
      >
        この欄を読み飛ばす（Tab で表示）
      </VisuallyHidden>
      <p id="vh-demo-end">Tab キーで上の隠しリンクが現れます。</p>
    </div>
  );
}
