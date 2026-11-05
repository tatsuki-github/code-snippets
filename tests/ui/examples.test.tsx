// @vitest-environment jsdom
import { render } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

const demos = import.meta.glob("../../scripts/catalog/ui-library/*.example.tsx", { eager: true }) as Record<string, { default: React.ComponentType }>;

describe("全 Example が警告なしで描画・アンマウントできる", () => {
  it("Example が 59 件以上ある", () => {
    expect(Object.keys(demos).length).toBeGreaterThanOrEqual(59);
  });
  for (const [path, mod] of Object.entries(demos)) {
    const name = path.split("/").pop()!.replace(".example.tsx", "");
    it(name, () => {
      const errors: unknown[][] = [];
      const err = vi.spyOn(console, "error").mockImplementation((...a) => { errors.push(a); });
      const warn = vi.spyOn(console, "warn").mockImplementation((...a) => { errors.push(a); });
      const Demo = mod.default;
      const { unmount } = render(<Demo />);
      unmount();
      err.mockRestore();
      warn.mockRestore();
      expect(errors.map((e) => String(e[0]).slice(0, 160))).toEqual([]);
    });
  }
});
