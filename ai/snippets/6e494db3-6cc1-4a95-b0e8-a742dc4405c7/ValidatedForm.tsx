/**
 * ValidatedForm / FormMessage / ValidatorInput — ブラウザ標準の制約検証（required・type・pattern など）を使い、日本語のエラーをその場に出すフォーム
 *
 * 設計参考: Radix UI Form, Base UI Form, daisyUI Validator
 * - 送信時に各入力欄の ValidityState を調べ、最初に当てはまる理由（valueMissing など）ごとの文言を FormMessage に出す
 * - エラーの欄には aria-invalid と aria-describedby（エラー文の id）を付け、最初のエラー欄へフォーカスを移す
 * - 一度触った（または送信した）欄は入力のたびに検証し直す。validate で独自の検証（setCustomValidity）も足せる
 * - serverErrors（サーバーから返ったエラー）も同じ場所に出し、その欄を書き換えたら消す。"_form" はフォーム全体のエラー
 * - ValidatorInput は単体の入力欄で、触った後（blur 後）だけ不正の色とヒントを出す（daisyUI Validator 相当）
 */

import {
  createContext,
  FormEvent,
  FormHTMLAttributes,
  InputHTMLAttributes,
  ReactNode,
  SyntheticEvent,
  useContext,
  useEffect,
  useId,
  useRef,
  useState,
} from "react";

export type ValidityKey =
  | "valueMissing"
  | "typeMismatch"
  | "patternMismatch"
  | "tooShort"
  | "tooLong"
  | "rangeUnderflow"
  | "rangeOverflow"
  | "stepMismatch"
  | "badInput"
  | "customError";

export const VALIDITY_KEYS: ValidityKey[] = [
  "valueMissing",
  "badInput",
  "typeMismatch",
  "patternMismatch",
  "tooShort",
  "tooLong",
  "rangeUnderflow",
  "rangeOverflow",
  "stepMismatch",
  "customError",
];

type ValidityLike = Partial<Record<ValidityKey, boolean>>;
type FieldEl = HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement;

/** 最初に当てはまる不正の理由（正しければ null） */
export function firstInvalidKey(validity: ValidityLike): ValidityKey | null {
  return VALIDITY_KEYS.find((k) => validity[k]) ?? null;
}

export interface FieldAttrs {
  type?: string;
  minLength?: number;
  maxLength?: number;
  min?: string;
  max?: string;
  step?: string;
  validationMessage?: string;
}

/** 理由ごとの既定の日本語メッセージ */
export function defaultMessage(key: ValidityKey, a: FieldAttrs = {}): string {
  switch (key) {
    case "valueMissing":
      return a.type === "checkbox"
        ? "チェックを入れてください。"
        : "入力してください。";
    case "typeMismatch":
      return a.type === "email"
        ? "メールアドレスの形式で入力してください。"
        : a.type === "url"
          ? "URL の形式で入力してください。"
          : "形式が正しくありません。";
    case "patternMismatch":
      return "指定された形式で入力してください。";
    case "tooShort":
      return `${a.minLength ?? ""} 文字以上で入力してください。`;
    case "tooLong":
      return `${a.maxLength ?? ""} 文字以内で入力してください。`;
    case "rangeUnderflow":
      return `${a.min ?? ""} 以上の値を入力してください。`;
    case "rangeOverflow":
      return `${a.max ?? ""} 以下の値を入力してください。`;
    case "stepMismatch":
      return `${a.step ?? ""} 刻みの値を入力してください。`;
    case "badInput":
      return "数値を入力してください。";
    case "customError":
      return a.validationMessage || "入力内容を確認してください。";
  }
}

const isField = (el: Element | null): el is FieldEl =>
  !!el &&
  (el instanceof HTMLInputElement ||
    el instanceof HTMLSelectElement ||
    el instanceof HTMLTextAreaElement);

/** フォームの値を { name: 値 }（同じ name が複数なら配列）にする */
export function collectValues(
  form: HTMLFormElement,
): Record<string, FormDataEntryValue | FormDataEntryValue[]> {
  const out: Record<string, FormDataEntryValue | FormDataEntryValue[]> = {};
  new FormData(form).forEach((value, key) => {
    const prev = out[key];
    out[key] =
      prev === undefined
        ? value
        : Array.isArray(prev)
          ? [...prev, value]
          : [prev, value];
  });
  return out;
}

export interface FieldError {
  key: ValidityKey | "server";
  message: string;
}

interface FormCtx {
  errors: Record<string, FieldError | undefined>;
  messageId: (name: string) => string;
}
const Ctx = createContext<FormCtx | null>(null);

export interface ValidatedFormProps extends Omit<
  FormHTMLAttributes<HTMLFormElement>,
  "onSubmit"
> {
  onSubmit?: (
    values: Record<string, FormDataEntryValue | FormDataEntryValue[]>,
    event: FormEvent<HTMLFormElement>,
  ) => void | Promise<void>;
  /** 理由ごとの文言（全欄共通）。関数なら欄の要素から作る */
  messages?: Partial<Record<ValidityKey, string | ((el: FieldEl) => string)>>;
  /** 欄ごとの独自検証。文字列を返すとエラー */
  validate?: Record<
    string,
    (value: string, form: HTMLFormElement) => string | null | undefined
  >;
  serverErrors?: Record<string, string | undefined>;
  children?: ReactNode;
}

export function ValidatedForm({
  onSubmit,
  messages,
  validate,
  serverErrors,
  children,
  onBlur,
  onInput,
  onChange,
  ...rest
}: ValidatedFormProps) {
  const base = useId().replace(/:/g, "");
  const formRef = useRef<HTMLFormElement>(null);
  const [clientErrors, setClientErrors] = useState<
    Record<string, FieldError | undefined>
  >({});
  const [dismissed, setDismissed] = useState<Set<string>>(new Set());
  const [busy, setBusy] = useState(false);
  const touched = useRef(new Set<string>());
  const messageId = (name: string) =>
    `${base}-${name.replace(/[^\w-]/g, "_")}-msg`;

  // 新しいサーバーエラーが届いたら（内容が変わったら）出し直す
  const serverKey = JSON.stringify(serverErrors ?? {});
  useEffect(() => setDismissed(new Set()), [serverKey]);

  const errorOf = (el: FieldEl): FieldError | undefined => {
    const custom = validate?.[el.name];
    const customMessage = custom
      ? custom(el.value, el.form as HTMLFormElement) || ""
      : "";
    if (custom) el.setCustomValidity(customMessage);
    const key = firstInvalidKey(el.validity);
    if (!key) return undefined;
    const m = messages?.[key];
    if (key === "customError" && customMessage && !m)
      return { key, message: customMessage };
    const message =
      typeof m === "function"
        ? m(el)
        : (m ??
          defaultMessage(key, {
            type: el.type,
            minLength: "minLength" in el ? el.minLength : undefined,
            maxLength: "maxLength" in el ? el.maxLength : undefined,
            min: el.getAttribute("min") ?? undefined,
            max: el.getAttribute("max") ?? undefined,
            step: el.getAttribute("step") ?? undefined,
            validationMessage: el.validationMessage,
          }));
    return { key, message };
  };

  const errors: Record<string, FieldError | undefined> = { ...clientErrors };
  for (const [name, message] of Object.entries(serverErrors ?? {})) {
    if (message && !dismissed.has(name) && !errors[name])
      errors[name] = { key: "server", message };
  }

  // aria-invalid / aria-describedby を入力欄に反映する
  useEffect(() => {
    const form = formRef.current;
    if (!form) return;
    for (const el of Array.from(form.elements)) {
      if (!isField(el) || !el.name) continue;
      const id = messageId(el.name);
      const ids = (el.getAttribute("aria-describedby") ?? "")
        .split(/\s+/)
        .filter((t) => t && t !== id);
      if (errors[el.name]) {
        el.setAttribute("aria-invalid", "true");
        el.setAttribute("aria-describedby", [...ids, id].join(" "));
      } else {
        el.removeAttribute("aria-invalid");
        if (ids.length) el.setAttribute("aria-describedby", ids.join(" "));
        else el.removeAttribute("aria-describedby");
      }
    }
  });

  const revalidate = (e: SyntheticEvent<HTMLFormElement>, mark: boolean) => {
    const el = e.target as Element;
    if (!isField(el) || !el.name) return;
    if (serverErrors?.[el.name] && !mark)
      setDismissed((s) => new Set(s).add(el.name));
    if (mark && el.value !== "") touched.current.add(el.name);
    if (!touched.current.has(el.name)) return;
    const err = errorOf(el);
    setClientErrors((prev) => ({ ...prev, [el.name]: err }));
  };

  const handleSubmit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const form = e.currentTarget;
    const next: Record<string, FieldError | undefined> = {};
    let firstBad: FieldEl | null = null;
    for (const el of Array.from(form.elements)) {
      if (!isField(el) || !el.name || !el.willValidate) continue;
      touched.current.add(el.name);
      const err = errorOf(el);
      if (err && !next[el.name]) next[el.name] = err;
      if (err && !firstBad) firstBad = el;
    }
    setClientErrors(next);
    setDismissed(new Set(Object.keys(serverErrors ?? {})));
    if (firstBad) {
      firstBad.focus();
      return;
    }
    if (!onSubmit) return;
    setBusy(true);
    try {
      await onSubmit(collectValues(form), e);
    } finally {
      setBusy(false);
      setDismissed(new Set());
    }
  };

  return (
    <Ctx.Provider value={{ errors, messageId }}>
      <form
        ref={formRef}
        noValidate
        aria-busy={busy || undefined}
        {...rest}
        onSubmit={handleSubmit}
        onBlur={(e) => {
          onBlur?.(e);
          revalidate(e, true);
        }}
        onInput={(e) => {
          onInput?.(e);
          revalidate(e, false);
        }}
        onChange={(e) => {
          onChange?.(e);
          const el = e.target as Element;
          if (
            el instanceof HTMLSelectElement ||
            (el instanceof HTMLInputElement &&
              (el.type === "checkbox" || el.type === "radio"))
          ) {
            touched.current.add(el.name);
            revalidate(e, false);
          }
        }}
      >
        {children}
      </form>
    </Ctx.Provider>
  );
}

export interface FormMessageProps {
  /** 入力欄の name（フォーム全体のエラーは "_form"） */
  name: string;
  /** この理由のときだけ children を出す */
  match?: ValidityKey | "server";
  children?: ReactNode;
  className?: string;
}

export function FormMessage({
  name,
  match,
  children,
  className = "",
}: FormMessageProps) {
  const ctx = useContext(Ctx);
  const err = ctx?.errors[name];
  if (!ctx || !err) return null;
  if (match && err.key !== match) return null;
  return (
    <p
      id={ctx.messageId(name)}
      role={name === "_form" ? "alert" : undefined}
      data-error={err.key}
      className={`text-xs text-red-600 ${className}`}
    >
      {match && children ? children : err.message}
    </p>
  );
}

export interface ValidatorInputProps extends InputHTMLAttributes<HTMLInputElement> {
  /** 不正なときに出すヒント */
  hint?: ReactNode;
}

export function ValidatorInput({
  hint,
  className = "",
  onBlur,
  onInput,
  onInvalid,
  id,
  ...rest
}: ValidatorInputProps) {
  const auto = useId();
  const inputId = id ?? auto;
  const hintId = `${inputId}-hint`;
  const [touched, setTouched] = useState(false);
  const [invalid, setInvalid] = useState(false);
  const show = touched && invalid;
  return (
    <span className="inline-flex w-full flex-col gap-1">
      <input
        id={inputId}
        aria-invalid={show || undefined}
        aria-describedby={show && hint ? hintId : undefined}
        {...rest}
        onBlur={(e) => {
          onBlur?.(e);
          setTouched(true);
          setInvalid(!e.currentTarget.validity.valid);
        }}
        onInput={(e) => {
          onInput?.(e);
          if (touched) setInvalid(!e.currentTarget.validity.valid);
        }}
        onInvalid={(e) => {
          onInvalid?.(e);
          setTouched(true);
          setInvalid(true);
        }}
        className={`w-full rounded-md border px-3 py-2 text-sm outline-none focus:ring-2 ${
          show
            ? "border-red-500 focus:ring-red-200"
            : touched
              ? "border-emerald-500 focus:ring-emerald-200"
              : "border-slate-300 focus:ring-indigo-200"
        } ${className}`}
      />
      {show && hint && (
        <span id={hintId} className="text-xs text-red-600">
          {hint}
        </span>
      )}
    </span>
  );
}
