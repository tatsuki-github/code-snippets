// @vitest-environment jsdom
import {
  act,
  fireEvent,
  render,
  renderHook,
  screen,
} from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { ReactNode, useState } from "react";
import { describe, expect, it, vi } from "vitest";
import { Label } from "../../scripts/catalog/ui-library/Label";
import {
  DirectionProvider,
  directionOf,
  logicalArrow,
  useDirection,
} from "../../scripts/catalog/ui-library/Direction";
import {
  Item,
  ItemContent,
  ItemGroup,
  ItemMedia,
  ItemSeparator,
  ItemTitle,
} from "../../scripts/catalog/ui-library/Item";
import {
  Select,
  SelectContent,
  SelectGroup,
  SelectItem,
  SelectLabel,
  SelectTrigger,
  SelectValue,
  typeaheadMatch,
} from "../../scripts/catalog/ui-library/Select";
import {
  collectAnswers,
  isAnswered,
  Questionnaire,
  shortcutIndex,
  shortcutKey,
  toggleValue,
  validateItem,
  visibleItems,
  type QuestionItem,
} from "../../scripts/catalog/ui-library/Questionnaire";

describe("Label", () => {
  it("押すと入力欄に効き、必須は読み上げでも伝える", async () => {
    render(
      <>
        <Label htmlFor="x" required>
          名前
        </Label>
        <input id="x" />
        <Label htmlFor="c" disabled>
          無効
        </Label>
      </>,
    );
    expect(screen.getByLabelText(/名前/)).toBe(document.getElementById("x"));
    expect(screen.getByText("（必須）").className).toBe("sr-only");
    await userEvent.click(screen.getByText("名前"));
    expect(document.activeElement).toBe(document.getElementById("x"));
    expect(screen.getByText("無効").closest("label")!.dataset.disabled).toBe(
      "true",
    );
  });
});

describe("Direction", () => {
  it("rtl では左右の矢印が入れ替わる。言語コードから向きを出す", () => {
    expect(logicalArrow("ArrowRight", "ltr")).toBe("next");
    expect(logicalArrow("ArrowRight", "rtl")).toBe("prev");
    expect(logicalArrow("ArrowLeft", "rtl")).toBe("next");
    expect(logicalArrow("ArrowUp", "ltr")).toBeNull();
    expect(directionOf("ar-EG")).toBe("rtl");
    expect(directionOf("he")).toBe("rtl");
    expect(directionOf("ja-JP")).toBe("ltr");
  });
  it("Provider の値を読み、syncDocument は外すと元に戻す", () => {
    expect(renderHook(() => useDirection()).result.current).toBe("ltr");
    const wrapper = ({ children }: { children: ReactNode }) => (
      <DirectionProvider direction="rtl">{children}</DirectionProvider>
    );
    expect(renderHook(() => useDirection(), { wrapper }).result.current).toBe(
      "rtl",
    );
    document.documentElement.setAttribute("dir", "ltr");
    const { unmount } = render(
      <DirectionProvider direction="rtl" syncDocument>
        x
      </DirectionProvider>,
    );
    expect(document.documentElement.getAttribute("dir")).toBe("rtl");
    unmount();
    expect(document.documentElement.getAttribute("dir")).toBe("ltr");
    document.documentElement.removeAttribute("dir");
  });
});

describe("Item", () => {
  it("ItemGroup の中では listitem になり、href でリンクになる", () => {
    render(
      <ItemGroup aria-label="メンバー">
        <Item variant="outline">
          <ItemMedia variant="avatar">佐</ItemMedia>
          <ItemContent>
            <ItemTitle>佐藤</ItemTitle>
          </ItemContent>
        </Item>
        <ItemSeparator />
        <Item href="/tanaka">
          <ItemContent>
            <ItemTitle>田中</ItemTitle>
          </ItemContent>
        </Item>
      </ItemGroup>,
    );
    expect(screen.getByRole("list", { name: "メンバー" })).toBeTruthy();
    expect(screen.getAllByRole("listitem")).toHaveLength(2);
    expect(
      screen.getByRole("link", { name: "田中" }).getAttribute("href"),
    ).toBe("/tanaka");
    expect(screen.getByRole("separator")).toBeTruthy();
  });
  it("グループの外ではただの div", () => {
    const { container } = render(
      <Item size="xs">
        <ItemTitle>x</ItemTitle>
      </Item>,
    );
    expect(
      (container.firstElementChild as HTMLElement).getAttribute("role"),
    ).toBeNull();
    expect((container.firstElementChild as HTMLElement).dataset.size).toBe(
      "xs",
    );
  });
});

describe("Select", () => {
  const opts = [
    { value: "tokyo", text: "東京" },
    { value: "tochigi", text: "栃木" },
    { value: "osaka", text: "大阪" },
    { value: "t2", text: "Toyama" },
    { value: "t3", text: "tottori" },
  ];
  it("先頭一致: 同じ文字の連打は次の候補へ、違う文字の並びは先頭一致", () => {
    expect(typeaheadMatch(opts, "t", null)).toBe("t2");
    expect(typeaheadMatch(opts, "t", "t2")).toBe("t3");
    expect(typeaheadMatch(opts, "tt", "t3")).toBe("t2");
    expect(typeaheadMatch(opts, "tot", null)).toBe("t3");
    expect(typeaheadMatch(opts, "ＴＯ", null)).toBe("t2");
    expect(typeaheadMatch(opts, "x", null)).toBeNull();
    expect(typeaheadMatch([], "a", null)).toBeNull();
  });

  function Demo({ onChange = () => {} }: { onChange?: (v: string) => void }) {
    const [v, setV] = useState<string | null>(null);
    return (
      <form data-testid="form">
        <span id="lbl">都市</span>
        <Select
          value={v}
          onValueChange={(x) => {
            setV(x);
            onChange(x);
          }}
          items={{
            tokyo: "東京",
            osaka: "大阪",
            nagoya: "名古屋",
            sapporo: "札幌",
          }}
          name="city"
        >
          <SelectTrigger aria-labelledby="lbl">
            <SelectValue placeholder="未選択" />
          </SelectTrigger>
          <SelectContent>
            <SelectGroup>
              <SelectLabel>主要都市</SelectLabel>
              <SelectItem value="tokyo">東京</SelectItem>
              <SelectItem value="osaka" disabled>
                大阪
              </SelectItem>
              <SelectItem value="nagoya">名古屋</SelectItem>
            </SelectGroup>
            <SelectItem value="sapporo">札幌</SelectItem>
          </SelectContent>
        </Select>
        <button type="button">外</button>
      </form>
    );
  }

  it("combobox の属性。Enter で開き、無効な項目を飛ばして移動し、Enter で決定してフォーカスを戻す", async () => {
    const onChange = vi.fn();
    render(<Demo onChange={onChange} />);
    const trigger = screen.getByRole("combobox", { name: "都市" });
    expect(trigger.getAttribute("aria-expanded")).toBe("false");
    expect(trigger.textContent).toContain("未選択");
    trigger.focus();
    await userEvent.keyboard("{Enter}");
    const list = screen.getByRole("listbox", { name: "都市" });
    expect(trigger.getAttribute("aria-expanded")).toBe("true");
    expect(trigger.getAttribute("aria-controls")).toBe(list.id);
    expect(document.activeElement).toBe(list);
    expect(
      document.getElementById(list.getAttribute("aria-activedescendant")!)!
        .textContent,
    ).toBe("東京");
    await userEvent.keyboard("{ArrowDown}");
    expect(
      document.getElementById(list.getAttribute("aria-activedescendant")!)!
        .textContent,
    ).toBe("名古屋");
    await userEvent.keyboard("{End}");
    expect(
      document.getElementById(list.getAttribute("aria-activedescendant")!)!
        .textContent,
    ).toBe("札幌");
    await userEvent.keyboard("{Enter}");
    expect(onChange).toHaveBeenCalledWith("sapporo");
    expect(screen.queryByRole("listbox")).toBeNull();
    expect(document.activeElement).toBe(trigger);
    expect(trigger.textContent).toContain("札幌");
    expect(
      new FormData(screen.getByTestId("form") as HTMLFormElement).get("city"),
    ).toBe("sapporo");
  });
  it("選択中の項目は aria-selected。グループは名前付き。Esc で閉じる", async () => {
    render(<Demo />);
    const trigger = screen.getByRole("combobox");
    await userEvent.click(trigger);
    await userEvent.click(screen.getByRole("option", { name: "名古屋" }));
    await userEvent.click(trigger);
    expect(
      screen
        .getByRole("option", { name: "名古屋" })
        .getAttribute("aria-selected"),
    ).toBe("true");
    expect(
      screen
        .getByRole("option", { name: "大阪" })
        .getAttribute("aria-disabled"),
    ).toBe("true");
    expect(screen.getByRole("group", { name: "主要都市" })).toBeTruthy();
    await userEvent.click(screen.getByRole("option", { name: "大阪" }));
    expect(screen.getByRole("listbox")).toBeTruthy();
    await userEvent.keyboard("{Escape}");
    expect(screen.queryByRole("listbox")).toBeNull();
    expect(document.activeElement).toBe(trigger);
  });
  it("閉じているときに文字を打つと、その文字で始まる項目を強調して開く。外側のクリックで閉じる", async () => {
    render(<Demo />);
    const trigger = screen.getByRole("combobox");
    trigger.focus();
    fireEvent.keyDown(trigger, { key: "札" });
    const list = screen.getByRole("listbox");
    expect(
      document.getElementById(list.getAttribute("aria-activedescendant")!)!
        .textContent,
    ).toBe("札幌");
    fireEvent.mouseDown(screen.getByRole("button", { name: "外" }));
    expect(screen.queryByRole("listbox")).toBeNull();
  });
  it("無効・エラーの状態", () => {
    render(
      <Select disabled invalid>
        <SelectTrigger aria-label="x">
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          <SelectItem value="a">a</SelectItem>
        </SelectContent>
      </Select>,
    );
    const t = screen.getByRole("combobox", { name: "x" }) as HTMLButtonElement;
    expect(t.disabled).toBe(true);
    expect(t.getAttribute("aria-invalid")).toBe("true");
  });
});

const items: QuestionItem[] = [
  {
    name: "purpose",
    type: "single",
    title: "目的",
    required: true,
    choices: [
      { value: "faq", label: "問い合わせ" },
      { value: "other", label: "その他" },
    ],
  },
  {
    name: "detail",
    type: "text",
    title: "詳しく",
    required: true,
    when: (a) => a.purpose === "other",
  },
  {
    name: "sources",
    type: "multiple",
    title: "データ",
    max: 2,
    choices: ["a", "b", "c"].map((v) => ({ value: v, label: v.toUpperCase() })),
  },
  { name: "comment", type: "text", title: "要望", skippable: true },
];

describe("Questionnaire の計算", () => {
  it("条件付きの設問・回答済みの判定・検査", () => {
    expect(visibleItems(items, {}).map((i) => i.name)).toEqual([
      "purpose",
      "sources",
      "comment",
    ]);
    expect(
      visibleItems(items, { purpose: "other" }).map((i) => i.name),
    ).toEqual(["purpose", "detail", "sources", "comment"]);
    expect(isAnswered(" ")).toBe(false);
    expect(isAnswered([])).toBe(false);
    expect(isAnswered(["a"])).toBe(true);
    expect(validateItem(items[0], undefined, {})).toBe("選んでください");
    expect(validateItem(items[1], "", {})).toBe("入力してください");
    expect(validateItem(items[2], ["a", "b", "c"], {})).toBe(
      "2 個までにしてください",
    );
    expect(
      validateItem(
        {
          ...items[3],
          validate: (v) => (String(v).length > 3 ? "長すぎます" : null),
        },
        "abcd",
        {},
      ),
    ).toBe("長すぎます");
  });
  it("隠れた設問の古い回答は送らない。ショートカットと複数選択の切り替え", () => {
    expect(
      collectAnswers(items, { purpose: "faq", detail: "古い", sources: ["a"] }),
    ).toEqual({ purpose: "faq", sources: ["a"] });
    expect(shortcutKey(0, "letters")).toBe("A");
    expect(shortcutKey(2, "numbers")).toBe("3");
    expect(shortcutKey(9, "numbers")).toBeNull();
    expect(shortcutIndex("b", "letters", 3)).toBe(1);
    expect(shortcutIndex("d", "letters", 3)).toBe(-1);
    expect(shortcutIndex("2", "numbers", 3)).toBe(1);
    expect(toggleValue(undefined, "a")).toEqual(["a"]);
    expect(toggleValue(["a"], "a")).toEqual([]);
    expect(toggleValue(["a", "b"], "c", 2)).toEqual(["a", "b"]);
  });
});

describe("Questionnaire の操作", () => {
  it("未回答で次へ → エラーと aria-invalid。キーで選んで進み、条件の設問を出し、最後に送信", async () => {
    const onSubmit = vi.fn();
    render(<Questionnaire items={items} onSubmit={onSubmit} />);
    expect(
      screen
        .getByRole("progressbar", { name: "進み具合" })
        .getAttribute("aria-valuetext"),
    ).toBe("3 問中 1 問目");
    await userEvent.click(screen.getByRole("button", { name: "次へ" }));
    expect(screen.getByRole("alert").textContent).toBe("選んでください");
    expect(
      screen
        .getByRole("radio", { name: /問い合わせ/ })
        .getAttribute("aria-invalid"),
    ).toBe("true");
    expect(
      (screen.getByRole("button", { name: "戻る" }) as HTMLButtonElement)
        .disabled,
    ).toBe(true);
    // B キーで「その他」→ 条件の設問が出て 4 問に
    fireEvent.keyDown(screen.getByRole("group", { name: /目的/ }), {
      key: "b",
    });
    expect(
      (screen.getByRole("radio", { name: /その他/ }) as HTMLInputElement)
        .checked,
    ).toBe(true);
    expect(screen.queryByRole("alert")).toBeNull();
    expect(screen.getByRole("progressbar").getAttribute("aria-valuetext")).toBe(
      "4 問中 1 問目",
    );
    await userEvent.click(screen.getByRole("button", { name: "次へ" }));
    const input = screen.getByRole("textbox", { name: /詳しく/ });
    await userEvent.type(input, "日報の要約{Enter}");
    expect(screen.getByRole("group", { name: "データ" })).toBeTruthy();
    expect(
      document.activeElement?.contains(
        screen.getByRole("group", { name: "データ" }),
      ),
    ).toBe(true);
    await userEvent.click(screen.getByRole("checkbox", { name: "A" }));
    await userEvent.click(screen.getByRole("checkbox", { name: "C" }));
    await userEvent.click(screen.getByRole("checkbox", { name: "B" }));
    expect(
      (screen.getByRole("checkbox", { name: "B" }) as HTMLInputElement).checked,
    ).toBe(false);
    await userEvent.click(screen.getByRole("button", { name: "次へ" }));
    expect(screen.getByRole("button", { name: "送信" })).toBeTruthy();
    await userEvent.click(screen.getByRole("button", { name: "スキップ" }));
    expect(onSubmit).toHaveBeenCalledWith({
      purpose: "other",
      detail: "日報の要約",
      sources: ["a", "c"],
    });
  });
  it("戻ると前の回答が残っている。答えを変えて条件の設問が消えたら送信に含めない", async () => {
    const onSubmit = vi.fn();
    render(
      <Questionnaire
        items={items}
        onSubmit={onSubmit}
        defaultAnswers={{ purpose: "other", detail: "x" }}
        active={undefined}
      />,
    );
    await userEvent.click(screen.getByRole("button", { name: "次へ" }));
    await userEvent.click(screen.getByRole("button", { name: "戻る" }));
    expect(
      (screen.getByRole("radio", { name: /その他/ }) as HTMLInputElement)
        .checked,
    ).toBe(true);
    await userEvent.click(screen.getByRole("radio", { name: /問い合わせ/ }));
    await userEvent.click(screen.getByRole("button", { name: "次へ" }));
    expect(screen.getByRole("group", { name: "データ" })).toBeTruthy();
    await userEvent.click(screen.getByRole("button", { name: "次へ" }));
    await act(
      async () =>
        void (await userEvent.click(
          screen.getByRole("button", { name: "送信" }),
        )),
    );
    expect(onSubmit).toHaveBeenCalledWith({ purpose: "faq" });
  });
});
