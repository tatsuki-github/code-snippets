import { ReactNode } from "react";
import { DataInteractive, Slot } from "./Slot";

/** asChild 対応のボタン（見た目だけを子要素に移す） */
function DemoButton({
  asChild = false,
  children,
  onClick,
}: {
  asChild?: boolean;
  children: ReactNode;
  onClick?: () => void;
}) {
  const Comp = asChild ? Slot : "button";
  return (
    <Comp
      className="inline-flex items-center rounded-md bg-indigo-600 px-3 py-1.5 text-sm font-medium text-white hover:bg-indigo-700"
      onClick={onClick}
    >
      {children}
    </Comp>
  );
}

export default function Demo() {
  return (
    <div className="space-y-4 text-sm text-slate-700">
      <div className="flex flex-wrap items-center gap-3">
        <DemoButton>普通のボタン</DemoButton>
        <DemoButton asChild>
          <a href="#slot-demo" className="underline-offset-2 hover:underline">
            リンクをボタンの見た目に
          </a>
        </DemoButton>
      </div>
      <DataInteractive>
        <a
          id="slot-demo"
          href="#slot-demo"
          className="block rounded-lg border border-slate-200 p-3 data-[active]:scale-[0.99] data-[focus-visible]:ring-2 data-[focus-visible]:ring-indigo-500 data-[hover]:bg-slate-50"
        >
          ホバー・フォーカス・押下の状態が data 属性で付きます
        </a>
      </DataInteractive>
    </div>
  );
}
