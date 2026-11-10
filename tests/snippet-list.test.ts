import { expect, it } from "vitest";
import { snippetList } from "../frontend/src/snippet-list";
import { defaultReuse, type Snippet } from "../shared/snippet";

const item = (
  id: string,
  title: string,
  extra: Partial<Snippet> = {},
): Snippet => ({
  schemaVersion: 2,
  id,
  title,
  description: "",
  files: [],
  reuse: defaultReuse(),
  provenance: [],
  technologies: ["TypeScript"],
  category: "Utilities",
  tags: ["date"],
  favorite: true,
  createdAt: "",
  updatedAt: "2026-01-01",
  revision: 1,
  ...extra,
});
const filters = {
  favorite: false,
  category: "すべて",
  technology: "すべて",
  tag: "",
  order: "updated",
};
it.each([
  { filter: { favorite: true }, excluded: { favorite: false } },
  { filter: { category: "Utilities" }, excluded: { category: "Components" } },
  {
    filter: { technology: "TypeScript" },
    excluded: { technologies: ["Python"] },
  },
  { filter: { tag: "date" }, excluded: { tags: ["other"] } },
])(
  "falls back to partial matches within each filter: $filter",
  ({ filter, excluded }) => {
    const items = [
      item("full", "和暦 変換", excluded),
      item("partial", "和暦"),
    ];
    expect(
      snippetList(items, "和暦 変換", { ...filters, ...filter }).map(
        (x) => x.id,
      ),
    ).toEqual(["partial"]);
    expect(snippetList(items, "和暦 変換", filters).map((x) => x.id)).toEqual([
      "full",
    ]);
  },
);
it("retains the selected sort order without mutating the source list", () => {
  const items = [item("b", "B"), item("a", "A", { updatedAt: "2026-02-01" })];
  expect(
    snippetList(items, "", { ...filters, order: "title" }).map((x) => x.id),
  ).toEqual(["a", "b"]);
  expect(snippetList(items, "", filters).map((x) => x.id)).toEqual(["a", "b"]);
  expect(items.map((x) => x.id)).toEqual(["b", "a"]);
});

it("keeps exact matches first by default while honoring explicit updated order", () => {
  const exact = item("exact", "needle", { updatedAt: "2026-01-01" });
  const weak = item("weak", "zzz", {
    description: "needle",
    updatedAt: "2026-11-01",
  });
  expect(
    snippetList([weak, exact], "needle", {
      ...filters,
      order: "relevance",
    }).map((s) => s.id),
  ).toEqual(["exact", "weak"]);
  expect(
    snippetList([weak, exact], "needle", filters).map((s) => s.id),
  ).toEqual(["weak", "exact"]);
});
