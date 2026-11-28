import { Terminal, type TerminalLine } from "./Terminal";

const lines: TerminalLine[] = [
  { text: "npx create-sample-app my-app" },
  { text: "✔ テンプレートを取得しました", kind: "output", tone: "success" },
  {
    text: "✔ 依存パッケージをインストールしました",
    kind: "output",
    tone: "success",
  },
  { text: "cd my-app && npm run dev" },
  { text: "ローカル: http://localhost:3000", kind: "output", tone: "muted" },
];

export default function Demo() {
  return (
    <div className="mx-auto max-w-xl p-4">
      <Terminal lines={lines} title="my-app — zsh" loop />
    </div>
  );
}
