import { useState } from "react";
import { TreeNode, TreeView } from "./TreeView";

const TREE: TreeNode[] = [
  {
    id: "src",
    label: "📁 src",
    children: [
      { id: "components", label: "📁 components", children: [{ id: "Button.tsx", label: "Button.tsx" }, { id: "Modal.tsx", label: "Modal.tsx" }] },
      { id: "App.tsx", label: "App.tsx" },
    ],
  },
  { id: "package.json", label: "package.json" },
];

export default function Demo() {
  const [selected, setSelected] = useState<string | null>("Button.tsx");

  return (
    <div className="max-w-xs space-y-2">
      <TreeView nodes={TREE} selectedId={selected} onSelect={setSelected} defaultExpanded={["src", "components"]} />
      <p className="text-sm text-slate-500">選択: {selected}</p>
    </div>
  );
}
