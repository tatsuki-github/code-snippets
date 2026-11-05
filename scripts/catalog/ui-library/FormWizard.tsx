import { useRef, useState, type ReactNode } from "react";

export type WizardStep = {
  id: string;
  title: string;
  content: ReactNode;
  /** 次へ進む前の検証。エラーメッセージを返すと進まない（非同期可）。 */
  validate?: () => string | null | Promise<string | null>;
};
export type FormWizardProps = {
  steps: WizardStep[];
  /** 最後のステップで「完了」を押したときに呼ばれる。例外を投げると画面にエラーを表示する。 */
  onFinish: () => void | Promise<void>;
  finishLabel?: string;
  className?: string;
};

/** 複数ステップの入力フロー（進捗表示・ステップごとの検証・戻る・二重送信防止）。入力値の保持は親で行う。 */
export function FormWizard({ steps, onFinish, finishLabel = "完了", className = "" }: FormWizardProps) {
  const [index, setIndex] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState(false);
  const lock = useRef(false);
  const last = index === steps.length - 1;
  const step = steps[index]!;

  const next = async () => {
    if (lock.current) return;
    lock.current = true;
    setBusy(true);
    setError(null);
    try {
      const problem = await step.validate?.();
      if (problem) return void setError(problem);
      if (last) {
        await onFinish();
        setDone(true);
      } else setIndex(index + 1);
    } catch (e) {
      setError(e instanceof Error ? e.message : "処理に失敗しました");
    } finally {
      lock.current = false;
      setBusy(false);
    }
  };

  if (done) return <p role="status" className="rounded border border-green-200 bg-green-50 p-4 text-green-800">送信が完了しました。</p>;
  return (
    <section className={className} aria-label="入力フロー">
      <ol className="mb-4 flex items-center gap-2 text-sm">
        {steps.map((s, i) => (
          <li key={s.id} aria-current={i === index ? "step" : undefined} className={`flex items-center gap-2 ${i === index ? "font-semibold text-blue-700" : i < index ? "text-slate-700" : "text-slate-400"}`}>
            <span className={`flex h-6 w-6 items-center justify-center rounded-full border text-xs ${i < index ? "border-blue-600 bg-blue-600 text-white" : i === index ? "border-blue-600" : "border-slate-300"}`} aria-hidden="true">{i < index ? "✓" : i + 1}</span>
            <span className="hidden sm:inline">{s.title}</span>
            {i < steps.length - 1 && <span aria-hidden="true" className="h-px w-6 bg-slate-300" />}
          </li>
        ))}
      </ol>
      <p className="sr-only" aria-live="polite">ステップ {index + 1} / {steps.length}: {step.title}</p>
      <div>{step.content}</div>
      {error && <p role="alert" className="mt-3 text-sm text-red-600">{error}</p>}
      <div className="mt-4 flex justify-between gap-2">
        <button type="button" disabled={index === 0 || busy} onClick={() => { setError(null); setIndex(index - 1); }} className="rounded border border-slate-300 px-4 py-2 disabled:opacity-40">戻る</button>
        <button type="button" disabled={busy} onClick={next} className="rounded bg-blue-600 px-4 py-2 text-white disabled:opacity-50">{busy ? "処理中…" : last ? finishLabel : "次へ"}</button>
      </div>
    </section>
  );
}
