// @vitest-environment jsdom
// Vitest + Testing Library の例（src/Counter.test.tsx）
import { screen } from "@testing-library/react";
import { useState, type ReactNode } from "react";
import { describe, expect, it } from "vitest";
import { renderWithProviders } from "./renderWithProviders";

const Theme = ({ children }: { children: ReactNode }) => <div data-theme="light">{children}</div>;

function Counter() {
  const [n, setN] = useState(0);
  return <button onClick={() => setN(n + 1)}>count: {n}</button>;
}

describe("Counter", () => {
  it("クリックで増える", async () => {
    const { user } = renderWithProviders(<Counter />, { providers: [Theme] });
    await user.click(screen.getByRole("button"));
    expect(screen.getByRole("button").textContent).toBe("count: 1");
  });
});
