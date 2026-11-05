import { renderToString } from "react-dom/server";
import { describe, expect, it } from "vitest";

// node 環境（document / window なし）で描画しても例外にならない = SSR / RSC 経由の初回描画で安全
const demos = import.meta.glob("../../scripts/catalog/ui-library/*.example.tsx", { eager: true }) as Record<string, { default: React.ComponentType }>;

describe("SSR（サーバー描画）", () => {
  for (const [path, mod] of Object.entries(demos)) {
    const name = path.split("/").pop()!.replace(".example.tsx", "");
    it(name, () => {
      expect(typeof window).toBe("undefined");
      const Demo = mod.default;
      expect(() => renderToString(<Demo />)).not.toThrow();
    });
  }
});
