// @vitest-environment jsdom
import { cleanup, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { useState } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { defaultReuse, type Reuse, type Snippet } from "../shared/snippet";
import { ReuseFields } from "../frontend/src/components/ReuseFields";
import { SnippetEditor } from "../frontend/src/components/SnippetEditor";
import { LibrarySidebar } from "../frontend/src/components/LibrarySidebar";
import { api, ApiError } from "../frontend/src/api";

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

describe("ReuseFields", () => {
  it("使用例ファイル名は Enter で複数行を入力できる", async () => {
    let latest: Reuse = defaultReuse();
    function Harness() {
      const [value, setValue] = useState(defaultReuse());
      latest = value;
      return <ReuseFields value={value} onChange={setValue} />;
    }
    render(<Harness />);
    await userEvent.click(screen.getByText("AI向けの利用情報"));
    await userEvent.type(
      screen.getByLabelText("使用例ファイル名（1行1項目）"),
      "a.example.ts{Enter}b.example.ts",
    );
    expect(latest.exampleFiles).toEqual(["a.example.ts", "b.example.ts"]);
  });
});

describe("SnippetEditor", () => {
  it("選択肢にない言語もそのまま表示し、tsx は TSX と表示する", () => {
    HTMLDialogElement.prototype.showModal ??= function () {
      this.open = true;
    };
    HTMLDialogElement.prototype.close ??= function () {
      this.open = false;
    };
    const initial: Snippet = {
      schemaVersion: 2,
      id: "",
      title: "x",
      description: "",
      technologies: [],
      category: "Utilities",
      tags: [],
      files: [
        { name: "A.tsx", language: "tsx", code: "", role: "implementation" },
        { name: "b.zig", language: "zig", code: "", role: "implementation" },
      ],
      favorite: false,
      createdAt: "",
      updatedAt: "",
      revision: 1,
      reuse: defaultReuse(),
      provenance: [],
    };
    render(
      <SnippetEditor
        initial={initial}
        categories={["Utilities"]}
        technologies={[]}
        busy={false}
        error=""
        onSave={async () => {}}
        onClose={() => {}}
      />,
    );
    const selects = screen.getAllByLabelText("言語") as HTMLSelectElement[];
    expect(selects.map((s) => s.value)).toEqual(["tsx", "zig"]);
    expect(selects.map((s) => s.selectedOptions[0]?.textContent)).toEqual([
      "TSX",
      "zig",
    ]);
    expect(screen.getByRole("button", { name: "b.zigを削除" })).toBeTruthy();
  });
});

describe("LibrarySidebar", () => {
  it("タグで絞り込んでいる間は「すべて」を選択中にしない", () => {
    const props = {
      items: [],
      technologies: [],
      categories: [],
      favorite: false,
      setFavorite: () => {},
      category: "すべて",
      setCategory: () => {},
      technology: "すべて",
      setTechnology: () => {},
      setTag: () => {},
    };
    const { rerender } = render(<LibrarySidebar {...props} tag="" />);
    const all = () => screen.getByRole("button", { name: /すべて/ });
    expect(all().className).toBe("active");
    rerender(<LibrarySidebar {...props} tag="hooks" />);
    expect(all().className).toBe("");
  });
});

describe("api", () => {
  const failure = (path: string) =>
    api(path).then(
      () => expect.unreachable("失敗するはず"),
      (e: ApiError) => e,
    );
  it("JSON 以外のエラー応答でも、既定のメッセージと状態コードで失敗する", async () => {
    vi.stubGlobal(
      "fetch",
      async () => new Response("<html>Bad Gateway</html>", { status: 502 }),
    );
    const error = await failure("/x");
    expect(error).toBeInstanceOf(ApiError);
    expect([error.name, error.message, error.status]).toEqual([
      "ApiError",
      "操作に失敗しました",
      502,
    ]);
    vi.stubGlobal("fetch", async () => new Response("null", { status: 400 }));
    expect((await failure("/x")).message).toBe("操作に失敗しました");
    vi.stubGlobal("fetch", async () =>
      Response.json({ error: "入力が不正です" }, { status: 400 }),
    );
    expect((await failure("/x")).message).toBe("入力が不正です");
  });
});
