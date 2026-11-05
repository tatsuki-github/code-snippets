import { useCallback, useEffect, useRef, useState, type ChangeEvent, type FocusEvent, type FormEvent } from "react";

export type FormErrors<V> = Partial<Record<keyof V, string>>;
export type UseFormOptions<V extends Record<string, unknown>> = {
  initialValues: V;
  /** 項目ごとのエラーメッセージを返す。エラーが無ければ空オブジェクト。 */
  validate?: (values: V) => FormErrors<V>;
  onSubmit: (values: V) => Promise<void> | void;
};

/** 軽量なフォーム状態管理: 値・エラー・touched・二重送信防止・送信エラー・リセット。 */
export function useForm<V extends Record<string, unknown>>({ initialValues, validate, onSubmit }: UseFormOptions<V>) {
  const initial = useRef(initialValues);
  const [values, setValues] = useState<V>(initialValues);
  const [touched, setTouched] = useState<Partial<Record<keyof V, boolean>>>({});
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [isSubmitting, setSubmitting] = useState(false);
  const [submitCount, setSubmitCount] = useState(0);
  const submitting = useRef(false); // state の更新を待たずに二重送信を防ぐ
  const mounted = useRef(true);
  useEffect(() => { mounted.current = true; return () => { mounted.current = false; }; }, []);
  const valuesRef = useRef(values);
  valuesRef.current = values;
  const handlers = useRef({ validate, onSubmit });
  handlers.current = { validate, onSubmit };

  const errors: FormErrors<V> = validate ? validate(values) : {};
  const visibleErrors: FormErrors<V> = {};
  for (const k of Object.keys(errors) as (keyof V)[]) if (touched[k] || submitCount > 0) visibleErrors[k] = errors[k];

  const setValue = useCallback(<K extends keyof V>(name: K, value: V[K]) => setValues((v) => ({ ...v, [name]: value })), []);
  const handleChange = useCallback((e: ChangeEvent<HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement>) => {
    const t = e.target;
    const value = t instanceof HTMLInputElement && t.type === "checkbox" ? t.checked : t.value;
    setValues((v) => ({ ...v, [t.name]: value }));
  }, []);
  const handleBlur = useCallback((e: FocusEvent<HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement>) => {
    const name = e.target.name;
    setTouched((t) => ({ ...t, [name]: true }));
  }, []);

  const handleSubmit = useCallback(async (e?: FormEvent) => {
    e?.preventDefault();
    if (submitting.current) return;
    setSubmitCount((n) => n + 1); // 以後はすべてのエラーを表示する
    const cur = valuesRef.current;
    if (Object.keys(handlers.current.validate?.(cur) ?? {}).length > 0) return;
    submitting.current = true;
    setSubmitting(true);
    setSubmitError(null);
    try {
      await handlers.current.onSubmit(cur);
    } catch (err) {
      if (mounted.current) setSubmitError(err instanceof Error ? err.message : "送信に失敗しました");
    } finally {
      submitting.current = false;
      if (mounted.current) setSubmitting(false);
    }
  }, []);

  const reset = useCallback((next?: V) => {
    if (next) initial.current = next;
    setValues(initial.current);
    setTouched({});
    setSubmitCount(0);
    setSubmitError(null);
  }, []);

  const getFieldProps = <K extends keyof V & string>(name: K) => ({
    name,
    value: (typeof values[name] === "boolean" ? undefined : (values[name] as string | number | undefined) ?? "") as string | number | undefined,
    checked: typeof values[name] === "boolean" ? (values[name] as boolean) : undefined,
    onChange: handleChange,
    onBlur: handleBlur,
    "aria-invalid": visibleErrors[name] ? (true as const) : undefined,
  });

  const isDirty = JSON.stringify(values) !== JSON.stringify(initial.current);
  return { values, errors: visibleErrors, isValid: Object.keys(errors).length === 0, touched, isSubmitting, submitError, isDirty, setValue, handleChange, handleBlur, handleSubmit, reset, getFieldProps };
}
