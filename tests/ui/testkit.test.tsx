// @vitest-environment jsdom
import { screen } from "@testing-library/react";
import { useState, type ReactNode } from "react";
import { describe, expect, it } from "vitest";
import { queryAllTextContents, renderWithProviders } from "../../scripts/catalog/scaffold-library/renderWithProviders";

const tag = (name: string) => ({ children }: { children: ReactNode }) => <div data-provider={name}>{children}</div>;
function Counter() {
  const [n, setN] = useState(0);
  return <button onClick={() => setN(n + 1)}>count: {n}</button>;
}

describe("renderWithProviders", () => {
  it("先頭の Provider が最も外側になり、userEvent で操作できる", async () => {
    const { user, container } = renderWithProviders(<Counter />, { providers: [tag("outer"), tag("inner")] });
    const outer = container.querySelector("[data-provider=outer]")!;
    expect(outer.querySelector("[data-provider=inner]")?.querySelector("button")).toBeTruthy();
    await user.click(screen.getByRole("button"));
    expect(screen.getByRole("button").textContent).toBe("count: 1");
  });
  it("Provider なしでも動き、queryAllTextContents が使える", () => {
    const { container } = renderWithProviders(<ul><li>a</li><li>b</li></ul>);
    expect(queryAllTextContents(container, "li")).toEqual(["a", "b"]);
  });
});
