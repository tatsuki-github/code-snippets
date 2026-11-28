import { Fragment, ReactNode } from "react";
import { FormatByte, FormatNumber } from "./FormatNumber";

const rows: { label: string; node: ReactNode }[] = [
  {
    label: "通貨（円）",
    node: <FormatNumber value={1234567} style="currency" currency="JPY" />,
  },
  {
    label: "通貨（米ドル）",
    node: (
      <FormatNumber
        value={1234.5}
        style="currency"
        currency="USD"
        locale="en-US"
      />
    ),
  },
  {
    label: "パーセント",
    node: (
      <FormatNumber value={0.1234} style="percent" maximumFractionDigits={1} />
    ),
  },
  {
    label: "増減（符号付き）",
    node: (
      <FormatNumber
        value={0.052}
        style="percent"
        signDisplay="exceptZero"
        maximumFractionDigits={1}
      />
    ),
  },
  {
    label: "短縮表記",
    node: (
      <FormatNumber
        value={12345678}
        notation="compact"
        prefix="約 "
        suffix=" 人"
      />
    ),
  },
  { label: "データ量（10 進）", node: <FormatByte value={1536000} /> },
  {
    label: "データ量（2 進）",
    node: (
      <FormatByte value={1536000} standard="binary" maximumFractionDigits={2} />
    ),
  },
  {
    label: "データ量（日本語）",
    node: <FormatByte value={5_300_000_000} unitDisplay="long" />,
  },
];

export default function Demo() {
  return (
    <dl className="grid max-w-md grid-cols-[auto_1fr] gap-x-6 gap-y-2 text-sm">
      {rows.map((r) => (
        <Fragment key={r.label}>
          <dt className="text-slate-500">{r.label}</dt>
          <dd className="font-medium text-slate-900">{r.node}</dd>
        </Fragment>
      ))}
    </dl>
  );
}
