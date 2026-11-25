import { ThemeToggle } from "./ThemeToggle";

// 初回のちらつきを防ぐには、themeInitScript を <head> の先頭で実行する:
// <script dangerouslySetInnerHTML={{ __html: themeInitScript }} />
export default function Demo() {
  return (
    <div className="space-y-3">
      <ThemeToggle />
      <ThemeToggle showLabels />
      <p className="text-sm text-slate-600 dark:text-slate-300">Tailwind の darkMode を "class" にすると dark: のスタイルが切り替わります。</p>
    </div>
  );
}
