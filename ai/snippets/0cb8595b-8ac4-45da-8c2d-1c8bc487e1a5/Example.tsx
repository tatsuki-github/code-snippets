import { Result } from "./Result";

export default function Demo() {
  const primary = "rounded-md bg-blue-600 px-4 py-2 text-sm text-white";
  const secondary = "rounded-md border border-slate-300 px-4 py-2 text-sm text-slate-700";
  return (
    <div className="grid gap-6 md:grid-cols-2">
      <Result
        status="success"
        title="申請を受け付けました"
        subTitle="承認されるとメールでお知らせします。"
        extra={
          <>
            <a href="#" className={primary}>
              申請一覧へ
            </a>
            <button type="button" className={secondary}>
              続けて申請する
            </button>
          </>
        }
      >
        受付番号: <span className="font-mono">A-2026-001234</span>
      </Result>
      <Result
        status="404"
        extra={
          <a href="#" className={primary}>
            トップページへ
          </a>
        }
      />
    </div>
  );
}
