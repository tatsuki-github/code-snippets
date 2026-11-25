/**
 * FormField / Fieldset — 任意の入力部品にラベル・説明・エラー・必須表示を正しく結び付ける入れ物
 *
 * 設計参考: shadcn/ui Field・Form, Ant Design Form.Item, Chakra UI Field・Fieldset
 * - 子は render prop で受け取り、id / aria-describedby / aria-invalid / aria-required を渡す
 *   （input・select・textarea・自作部品のどれでも同じ書き方で関連付けられる）
 * - 説明とエラーは両方とも aria-describedby に入れる。エラーは role="alert" ではなく
 *   aria-live="polite" で、入力のたびに読み上げが割り込まないようにする
 * - orientation="horizontal" でラベル左・入力右の 2 列（狭い画面では縦に戻る）
 * - Fieldset はラジオ・チェックボックス群のまとまり（legend 付き）。エラー表示も同じ形
 */

import { ReactNode, useId } from "react";

export interface FieldControlProps {
  id: string;
  "aria-describedby"?: string;
  "aria-invalid"?: true;
  "aria-required"?: true;
}

interface FormFieldProps {
  label: ReactNode;
  children: (control: FieldControlProps) => ReactNode;
  description?: ReactNode;
  error?: ReactNode;
  required?: boolean;
  /** 「任意」の表示（必須が多いフォームで任意の項目を示す） */
  optional?: boolean;
  orientation?: "vertical" | "horizontal";
  id?: string;
  className?: string;
}

/** 空でない id だけを空白区切りでつなぐ */
export function describedBy(...ids: (string | false | undefined | null)[]): string | undefined {
  const v = ids.filter(Boolean).join(" ");
  return v || undefined;
}

function Marker({ required, optional }: { required?: boolean; optional?: boolean }) {
  if (required)
    return (
      <span className="ml-1 text-red-600">
        <span aria-hidden>*</span>
        <span className="sr-only">（必須）</span>
      </span>
    );
  if (optional) return <span className="ml-2 rounded bg-slate-100 px-1.5 py-0.5 text-xs font-normal text-slate-500">任意</span>;
  return null;
}

export function FormField({ label, children, description, error, required, optional, orientation = "vertical", id, className = "" }: FormFieldProps) {
  const auto = useId();
  const controlId = id ?? `${auto}-control`;
  const descId = description ? `${controlId}-desc` : undefined;
  const errId = error ? `${controlId}-err` : undefined;
  const control: FieldControlProps = {
    id: controlId,
    "aria-describedby": describedBy(descId, errId),
    ...(error ? { "aria-invalid": true as const } : {}),
    ...(required ? { "aria-required": true as const } : {}),
  };
  const horizontal = orientation === "horizontal";
  return (
    <div className={[horizontal ? "grid gap-1 sm:grid-cols-[12rem_1fr] sm:items-start sm:gap-4" : "space-y-1", className].join(" ")}>
      <label htmlFor={controlId} className={["block text-sm font-medium text-slate-800", horizontal ? "sm:pt-2" : ""].join(" ")}>
        {label}
        <Marker required={required} optional={optional} />
      </label>
      <div className="space-y-1">
        {children(control)}
        {description && (
          <p id={descId} className="text-xs text-slate-500">
            {description}
          </p>
        )}
        <p id={errId} aria-live="polite" className="text-xs text-red-600 empty:hidden">
          {error}
        </p>
      </div>
    </div>
  );
}

interface FieldsetProps {
  legend: ReactNode;
  children: ReactNode;
  description?: ReactNode;
  error?: ReactNode;
  required?: boolean;
  className?: string;
}

export function Fieldset({ legend, children, description, error, required, className = "" }: FieldsetProps) {
  const id = useId();
  const descId = description ? `${id}-desc` : undefined;
  const errId = error ? `${id}-err` : undefined;
  return (
    <fieldset aria-describedby={describedBy(descId, errId)} aria-invalid={error ? true : undefined} className={["space-y-2", className].join(" ")}>
      <legend className="text-sm font-medium text-slate-800">
        {legend}
        <Marker required={required} />
      </legend>
      {description && (
        <p id={descId} className="text-xs text-slate-500">
          {description}
        </p>
      )}
      {children}
      <p id={errId} aria-live="polite" className="text-xs text-red-600 empty:hidden">
        {error}
      </p>
    </fieldset>
  );
}
