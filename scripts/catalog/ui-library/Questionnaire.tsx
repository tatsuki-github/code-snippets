/**
 * Questionnaire — 1 問ずつ進むアンケート・問診・ヒアリングフォーム
 *
 * 設計参考: shadcn/ui Questionnaire, Typeform
 * - 設問は配列で渡す: 単一選択（single）・複数選択（multiple）・自由記述（text）。required・skippable・
 *   条件付きの設問（when: それまでの回答で出す / 出さないを決める）・独自の検査（validate）に対応
 * - 各設問は fieldset で、設問文が legend。進み具合は名前付きの progressbar
 * - shortcuts: "letters"（A, B, C…）/ "numbers"（1, 2, 3…）で、入力欄の外ならキー 1 つで選べる
 * - 「次へ」で検査し、だめなら aria-invalid とエラー文を出して回答欄へフォーカス。進めたら新しい設問へフォーカスを移す
 * - 自由記述の 1 行入力は Enter で次へ（日本語入力の確定の Enter では進まない）
 * - 送信する回答は、条件で表示された設問だけ（隠れた設問の古い回答は含めない）
 * - shadcn は部品を組み合わせる形だが、ここでは再利用しやすいように設問データを渡す形にしている
 */

import {
  ChangeEvent,
  KeyboardEvent,
  ReactNode,
  useEffect,
  useId,
  useMemo,
  useRef,
  useState,
} from "react";

export type Answer = string | string[];
export type Answers = Record<string, Answer | undefined>;

export interface QuestionChoice {
  value: string;
  label: ReactNode;
  description?: ReactNode;
}

export interface QuestionItem {
  name: string;
  title: ReactNode;
  description?: ReactNode;
  type: "single" | "multiple" | "text";
  choices?: QuestionChoice[];
  required?: boolean;
  /** 「スキップ」ボタンを出す（required のときは出ない） */
  skippable?: boolean;
  placeholder?: string;
  /** 自由記述を複数行にする */
  multiline?: boolean;
  /** 自由記述の入力欄の読み上げ名（既定は設問文） */
  inputLabel?: string;
  /** multiple で選べる上限 */
  max?: number;
  /** それまでの回答から、この設問を出すかを決める */
  when?: (answers: Answers) => boolean;
  /** 独自の検査。エラー文を返すと進めない */
  validate?: (
    value: Answer | undefined,
    answers: Answers,
  ) => string | null | undefined;
}

const cx = (...c: (string | false | null | undefined)[]) =>
  c.filter(Boolean).join(" ");

// ---- 計算（DOM に依存しない） ----

export const visibleItems = (items: QuestionItem[], answers: Answers) =>
  items.filter((i) => !i.when || i.when(answers));

export const isAnswered = (v: Answer | undefined) =>
  Array.isArray(v) ? v.length > 0 : typeof v === "string" && v.trim() !== "";

export function validateItem(
  item: QuestionItem,
  value: Answer | undefined,
  answers: Answers,
): string | null {
  if (item.required && !isAnswered(value))
    return item.type === "text" ? "入力してください" : "選んでください";
  if (
    item.type === "multiple" &&
    item.max &&
    Array.isArray(value) &&
    value.length > item.max
  )
    return `${item.max} 個までにしてください`;
  return item.validate?.(value, answers) ?? null;
}

/** 表示された設問の回答だけを残す */
export const collectAnswers = (
  items: QuestionItem[],
  answers: Answers,
): Answers =>
  Object.fromEntries(
    visibleItems(items, answers)
      .filter((i) => answers[i.name] !== undefined)
      .map((i) => [i.name, answers[i.name]]),
  );

export const shortcutKey = (index: number, mode: "letters" | "numbers") =>
  mode === "numbers"
    ? index < 9
      ? String(index + 1)
      : null
    : index < 26
      ? String.fromCharCode(65 + index)
      : null;

/** キー入力から選択肢の番号を出す。対応しないキーは -1 */
export function shortcutIndex(
  key: string,
  mode: "letters" | "numbers",
  count: number,
) {
  const i =
    mode === "numbers"
      ? /^[1-9]$/.test(key)
        ? Number(key) - 1
        : -1
      : /^[a-z]$/i.test(key)
        ? key.toUpperCase().charCodeAt(0) - 65
        : -1;
  return i >= 0 && i < count ? i : -1;
}

/** 複数選択の切り替え（上限を超える追加は無視） */
export function toggleValue(
  current: Answer | undefined,
  value: string,
  max?: number,
): string[] {
  const list = Array.isArray(current) ? current : [];
  if (list.includes(value)) return list.filter((v) => v !== value);
  if (max && list.length >= max) return list;
  return [...list, value];
}

export interface QuestionnaireProps {
  items: QuestionItem[];
  onSubmit: (answers: Answers) => void | Promise<void>;
  defaultAnswers?: Answers;
  /** 表示中の設問（name）。制御するときに渡す */
  active?: string;
  onActiveChange?: (name: string) => void;
  onAnswersChange?: (answers: Answers) => void;
  shortcuts?: "letters" | "numbers" | false;
  labels?: {
    previous?: string;
    next?: string;
    skip?: string;
    submit?: string;
    submitting?: string;
  };
  className?: string;
}

export function Questionnaire({
  items,
  onSubmit,
  defaultAnswers = {},
  active,
  onActiveChange,
  onAnswersChange,
  shortcuts = "letters",
  labels = {},
  className,
}: QuestionnaireProps) {
  const base = useId();
  const [answers, setAnswers] = useState<Answers>(defaultAnswers);
  const visible = useMemo(() => visibleItems(items, answers), [items, answers]);
  const [innerActive, setInnerActive] = useState<string | undefined>(undefined);
  const requested = active ?? innerActive ?? visible[0]?.name;
  // 条件で表示中の設問が消えたら、残っている中で一番近い設問へ
  const index = Math.max(
    0,
    visible.findIndex((i) => i.name === requested),
  );
  const item = visible[index];
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const panelRef = useRef<HTMLDivElement>(null);
  const answerRef = useRef<HTMLElement | null>(null);
  const moved = useRef(false);
  const last = index === visible.length - 1;
  const t = {
    previous: "戻る",
    next: "次へ",
    skip: "スキップ",
    submit: "送信",
    submitting: "送信中…",
    ...labels,
  };

  useEffect(() => {
    // 進めた・戻ったときだけ、新しい設問へフォーカスを移す（最初の表示では奪わない）
    if (moved.current) panelRef.current?.focus();
    moved.current = false;
  }, [item?.name]);

  if (!item) return null;
  const value = answers[item.name];
  const ids = {
    legend: `${base}-legend`,
    desc: `${base}-desc`,
    err: `${base}-err`,
  };

  const setAnswer = (v: Answer) => {
    const next = { ...answers, [item.name]: v };
    setAnswers(next);
    onAnswersChange?.(next);
    if (error) setError(null);
  };
  const go = (name: string) => {
    moved.current = true;
    setError(null);
    if (active === undefined) setInnerActive(name);
    onActiveChange?.(name);
  };
  const fail = (msg: string) => {
    setError(msg);
    // 次の描画でエラーが出てから回答欄へ
    setTimeout(() => answerRef.current?.focus(), 0);
  };
  const next = async () => {
    const msg = validateItem(item, value, answers);
    if (msg) return fail(msg);
    if (!last) return go(visible[index + 1].name);
    setSubmitting(true);
    try {
      await onSubmit(collectAnswers(items, answers));
    } finally {
      setSubmitting(false);
    }
  };
  const skip = () => {
    const { [item.name]: _drop, ...rest } = answers;
    setAnswers(rest);
    onAnswersChange?.(rest);
    if (last) {
      setSubmitting(true);
      Promise.resolve(onSubmit(collectAnswers(items, rest))).finally(() =>
        setSubmitting(false),
      );
    } else go(visible[index + 1].name);
  };

  const onPanelKey = (e: KeyboardEvent<HTMLDivElement>) => {
    const target = e.target as HTMLElement;
    const typing =
      target.tagName === "TEXTAREA" ||
      (target.tagName === "INPUT" &&
        (target as HTMLInputElement).type === "text");
    if (
      typing ||
      !shortcuts ||
      item.type === "text" ||
      e.ctrlKey ||
      e.metaKey ||
      e.altKey
    )
      return;
    const i = shortcutIndex(e.key, shortcuts, item.choices?.length ?? 0);
    if (i < 0) return;
    e.preventDefault();
    const choice = item.choices![i];
    setAnswer(
      item.type === "single"
        ? choice.value
        : toggleValue(value, choice.value, item.max),
    );
  };

  const describedBy =
    [item.description ? ids.desc : null, error ? ids.err : null]
      .filter(Boolean)
      .join(" ") || undefined;
  const pct = Math.round(((index + 1) / visible.length) * 100);

  return (
    <div className={cx("flex flex-col gap-5", className)}>
      <div className="flex items-center gap-3">
        <div
          role="progressbar"
          aria-label="進み具合"
          aria-valuemin={1}
          aria-valuemax={visible.length}
          aria-valuenow={index + 1}
          aria-valuetext={`${visible.length} 問中 ${index + 1} 問目`}
          className="h-1.5 flex-1 overflow-hidden rounded-full bg-slate-100"
        >
          <div
            className="h-full rounded-full bg-blue-600 transition-[width]"
            style={{ width: `${pct}%` }}
          />
        </div>
        <span
          aria-hidden="true"
          className="text-xs tabular-nums text-slate-500"
        >
          {index + 1} / {visible.length}
        </span>
      </div>

      <div
        ref={panelRef}
        tabIndex={-1}
        onKeyDown={onPanelKey}
        className="rounded-lg outline-none focus-visible:ring-2 focus-visible:ring-blue-500 focus-visible:ring-offset-4"
      >
        <fieldset
          aria-describedby={describedBy}
          className="m-0 min-w-0 border-0 p-0"
        >
          <legend
            id={ids.legend}
            className="mb-1 text-lg font-semibold text-slate-900"
          >
            {item.title}
            {item.required && (
              <span className="ml-1 text-red-600" aria-hidden="true">
                *
              </span>
            )}
            {item.required && <span className="sr-only">（必須）</span>}
          </legend>
          {item.description && (
            <p id={ids.desc} className="mb-3 text-sm text-slate-500">
              {item.description}
            </p>
          )}

          {item.type === "text" ? (
            item.multiline ? (
              <textarea
                ref={(el) => void (answerRef.current = el)}
                aria-label={item.inputLabel}
                aria-labelledby={item.inputLabel ? undefined : ids.legend}
                aria-invalid={!!error || undefined}
                aria-describedby={describedBy}
                rows={4}
                placeholder={item.placeholder}
                value={typeof value === "string" ? value : ""}
                onChange={(e: ChangeEvent<HTMLTextAreaElement>) =>
                  setAnswer(e.target.value)
                }
                className={cx(
                  "mt-2 w-full rounded-md border px-3 py-2 text-sm focus-visible:outline-none focus-visible:ring-2",
                  error
                    ? "border-red-400 focus-visible:ring-red-500"
                    : "border-slate-300 focus-visible:ring-blue-500",
                )}
              />
            ) : (
              <input
                ref={(el) => void (answerRef.current = el)}
                type="text"
                aria-label={item.inputLabel}
                aria-labelledby={item.inputLabel ? undefined : ids.legend}
                aria-invalid={!!error || undefined}
                aria-describedby={describedBy}
                placeholder={item.placeholder}
                value={typeof value === "string" ? value : ""}
                onChange={(e) => setAnswer(e.target.value)}
                onKeyDown={(e) => {
                  if (
                    e.key === "Enter" &&
                    !e.nativeEvent.isComposing &&
                    e.keyCode !== 229
                  ) {
                    e.preventDefault();
                    void next();
                  }
                }}
                className={cx(
                  "mt-2 w-full rounded-md border px-3 py-2 text-sm focus-visible:outline-none focus-visible:ring-2",
                  error
                    ? "border-red-400 focus-visible:ring-red-500"
                    : "border-slate-300 focus-visible:ring-blue-500",
                )}
              />
            )
          ) : (
            <div className="mt-2 flex flex-col gap-2">
              {item.choices?.map((c, i) => {
                const checked =
                  item.type === "single"
                    ? value === c.value
                    : Array.isArray(value) && value.includes(c.value);
                const key = shortcuts ? shortcutKey(i, shortcuts) : null;
                return (
                  <label
                    key={c.value}
                    className={cx(
                      "flex cursor-pointer items-start gap-3 rounded-lg border px-3 py-2.5 text-sm transition has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-blue-500",
                      checked
                        ? "border-blue-500 bg-blue-50"
                        : "border-slate-200 hover:bg-slate-50",
                      error && !checked && "border-red-300",
                    )}
                  >
                    <input
                      ref={
                        i === 0
                          ? (el) => void (answerRef.current = el)
                          : undefined
                      }
                      type={item.type === "single" ? "radio" : "checkbox"}
                      name={`${base}-${item.name}`}
                      value={c.value}
                      checked={checked}
                      aria-invalid={(!!error && i === 0) || undefined}
                      onChange={() =>
                        setAnswer(
                          item.type === "single"
                            ? c.value
                            : toggleValue(value, c.value, item.max),
                        )
                      }
                      className="sr-only"
                    />
                    {key && (
                      <kbd
                        aria-hidden="true"
                        className={cx(
                          "inline-flex size-5 shrink-0 items-center justify-center rounded border font-mono text-[11px]",
                          checked
                            ? "border-blue-500 bg-blue-600 text-white"
                            : "border-slate-300 bg-white text-slate-500",
                        )}
                      >
                        {key}
                      </kbd>
                    )}
                    <span className="flex min-w-0 flex-col">
                      <span className="font-medium text-slate-900">
                        {c.label}
                      </span>
                      {c.description && (
                        <span className="text-xs text-slate-500">
                          {c.description}
                        </span>
                      )}
                    </span>
                    {checked && (
                      <span
                        aria-hidden="true"
                        className="ml-auto text-blue-600"
                      >
                        ✓
                      </span>
                    )}
                  </label>
                );
              })}
              {item.type === "multiple" && item.max && (
                <p className="text-xs text-slate-500">
                  {item.max} 個まで選べます
                </p>
              )}
            </div>
          )}
          {error && (
            <p id={ids.err} role="alert" className="mt-2 text-sm text-red-600">
              {error}
            </p>
          )}
        </fieldset>
      </div>

      <div className="flex items-center gap-2">
        <button
          type="button"
          onClick={() => go(visible[index - 1].name)}
          disabled={index === 0 || submitting}
          className="rounded-md px-3 py-2 text-sm text-slate-600 hover:bg-slate-100 disabled:invisible"
        >
          {t.previous}
        </button>
        <span className="flex-1" />
        {item.skippable && !item.required && (
          <button
            type="button"
            onClick={skip}
            disabled={submitting}
            className="rounded-md px-3 py-2 text-sm text-slate-600 hover:bg-slate-100"
          >
            {t.skip}
          </button>
        )}
        <button
          type="button"
          onClick={() => void next()}
          disabled={submitting}
          className="rounded-md bg-blue-600 px-4 py-2 text-sm font-medium text-white hover:bg-blue-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 focus-visible:ring-offset-2 disabled:opacity-60"
        >
          {last ? (submitting ? t.submitting : t.submit) : t.next}
        </button>
      </div>
    </div>
  );
}
