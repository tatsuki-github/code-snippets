// @vitest-environment jsdom
import {
  act,
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { createRef, useState } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import {
  AccessibleIcon,
  VisuallyHidden,
  hiddenStyleFor,
  visuallyHiddenStyle,
} from "../../scripts/catalog/ui-library/VisuallyHidden";
import {
  ClientOnly,
  Portal,
  resolveContainer,
} from "../../scripts/catalog/ui-library/Portal";
import {
  DataInteractive,
  Slot,
  composeRefs,
  interactiveDataAttrs,
  mergeProps,
} from "../../scripts/catalog/ui-library/Slot";
import {
  FocusTrap,
  getFocusable,
  wrapTarget,
} from "../../scripts/catalog/ui-library/FocusTrap";
import {
  ClickAwayListener,
  isOutside,
} from "../../scripts/catalog/ui-library/ClickAwayListener";
import {
  Collapse,
  Transition,
  collapseDuration,
  transitionClassName,
  transitionStyle,
} from "../../scripts/catalog/ui-library/Transition";
import {
  FormMessage,
  ValidatedForm,
  ValidatorInput,
  collectValues,
  defaultMessage,
  firstInvalidKey,
} from "../../scripts/catalog/ui-library/ValidatedForm";
import {
  CheckboxGroup,
  parentState,
  toggleAll,
  toggleOne,
} from "../../scripts/catalog/ui-library/CheckboxGroup";
import {
  Meter,
  meterLevel,
  meterPercent,
  normalizeRange,
} from "../../scripts/catalog/ui-library/Meter";
import {
  Autocomplete,
  filterSuggestions,
  normalizeText,
  splitMatch,
} from "../../scripts/catalog/ui-library/Autocomplete";
import {
  Listbox,
  edgeIndex,
  groupOptions,
  moveIndex,
  nextSelection,
  typeaheadIndex,
} from "../../scripts/catalog/ui-library/Listbox";
import {
  CloseButton,
  IconButton,
  UnstyledButton,
  iconButtonClasses,
} from "../../scripts/catalog/ui-library/IconButton";
import {
  FileButton,
  FileInput,
  formatBytes,
  formatFileNames,
  splitBySize,
} from "../../scripts/catalog/ui-library/FileInput";
import {
  DownloadTrigger,
  sanitizeFileName,
  toBlob,
} from "../../scripts/catalog/ui-library/DownloadTrigger";
import {
  Burger,
  burgerHeight,
  burgerLines,
} from "../../scripts/catalog/ui-library/Burger";
import {
  AbsoluteCenter,
  Bleed,
  Spacer,
  Wrap,
  absoluteCenterStyle,
  bleedStyle,
  spacerStyle,
  toLength,
} from "../../scripts/catalog/ui-library/Spacer";
import {
  For,
  Show,
  isShown,
  keyedItems,
} from "../../scripts/catalog/ui-library/Show";
import {
  SkipNavContent,
  SkipNavLink,
} from "../../scripts/catalog/ui-library/SkipNav";
import {
  LinkBox,
  LinkOverlay,
} from "../../scripts/catalog/ui-library/LinkOverlay";
import {
  Indicator,
  Ribbon,
  formatCount,
  indicatorPosition,
  shouldShowIndicator,
} from "../../scripts/catalog/ui-library/Indicator";
import {
  StatusDot,
  statusMeta,
} from "../../scripts/catalog/ui-library/StatusDot";
import {
  ToggleTip,
  shouldCloseToggleTip,
} from "../../scripts/catalog/ui-library/ToggleTip";
import {
  Overlay,
  lockBodyScroll,
  overlayColor,
} from "../../scripts/catalog/ui-library/Overlay";
import {
  Paper,
  paperClasses,
  shadowFromElevation,
} from "../../scripts/catalog/ui-library/Paper";
import {
  ThemeIcon,
  themeIconStyle,
} from "../../scripts/catalog/ui-library/ThemeIcon";

afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

/** 偽のタイマーに requestAnimationFrame も載せる（1 フレーム = 16ms） */
function fakeFrames() {
  vi.useFakeTimers();
  vi.stubGlobal(
    "requestAnimationFrame",
    (cb: FrameRequestCallback) =>
      setTimeout(() => cb(Date.now()), 16) as unknown as number,
  );
  vi.stubGlobal("cancelAnimationFrame", (id: number) => clearTimeout(id));
}

describe("VisuallyHidden / AccessibleIcon", () => {
  it("見た目だけ隠し、focusable はフォーカス中だけ見える", () => {
    expect(hiddenStyleFor(true, true)).toBeUndefined();
    expect(hiddenStyleFor(false, true)).toBe(visuallyHiddenStyle);
    render(
      <>
        <VisuallyHidden>隠し文字</VisuallyHidden>
        <VisuallyHidden as="a" href="#x" focusable>
          スキップ
        </VisuallyHidden>
      </>,
    );
    const text = screen.getByText("隠し文字");
    expect(text.style.position).toBe("absolute");
    expect(text.style.width).toBe("1px");
    const link = screen.getByText("スキップ");
    expect(link.hasAttribute("data-visually-hidden")).toBe(true);
    act(() => link.focus());
    expect(link.hasAttribute("data-visually-hidden")).toBe(false);
    act(() => link.blur());
    expect(link.hasAttribute("data-visually-hidden")).toBe(true);
  });

  it("AccessibleIcon はアイコンを aria-hidden にして名前を添える", () => {
    render(
      <button type="button">
        <AccessibleIcon label="設定">
          <svg data-testid="icon" />
        </AccessibleIcon>
      </button>,
    );
    expect(screen.getByTestId("icon").getAttribute("aria-hidden")).toBe("true");
    expect(screen.getByRole("button", { name: "設定" })).toBeTruthy();
  });
});

describe("Portal / ClientOnly", () => {
  it("container に描画し、disabled ならその場に描画する", () => {
    const box = document.createElement("div");
    document.body.appendChild(box);
    expect(resolveContainer()).toBe(document.body);
    expect(resolveContainer(() => box)).toBe(box);
    const { container } = render(
      <div>
        <Portal container={box}>
          <span>外へ</span>
        </Portal>
        <Portal disabled>
          <span>その場</span>
        </Portal>
      </div>,
    );
    expect(box.textContent).toBe("外へ");
    expect(container.textContent).toBe("その場");
    box.remove();
  });

  it("ClientOnly はマウント後に中身（関数も可）を出す", () => {
    render(
      <ClientOnly fallback={<span>待機</span>}>
        {() => <span>ブラウザ</span>}
      </ClientOnly>,
    );
    expect(screen.getByText("ブラウザ")).toBeTruthy();
    expect(screen.queryByText("待機")).toBeNull();
  });
});

describe("Slot / mergeProps / composeRefs / DataInteractive", () => {
  it("mergeProps は className 連結・style 合成・イベントを両方呼ぶ", () => {
    const calls: string[] = [];
    const merged = mergeProps<{
      className: string;
      style: Record<string, string>;
      onClick: () => void;
      title: string;
    }>(
      {
        className: "a",
        style: { color: "red", margin: "1px" },
        onClick: () => calls.push("1"),
        title: "x",
      },
      {
        className: "b",
        style: { color: "blue" },
        onClick: () => calls.push("2"),
        title: "y",
      },
    );
    expect(merged.className).toBe("a b");
    expect(merged.style).toEqual({ color: "blue", margin: "1px" });
    expect(merged.title).toBe("y");
    merged.onClick();
    expect(calls).toEqual(["1", "2"]);
  });

  it("composeRefs は関数 ref とオブジェクト ref の両方に渡す", () => {
    const obj = createRef<HTMLDivElement>();
    let got: HTMLDivElement | null = null;
    const el = document.createElement("div");
    composeRefs<HTMLDivElement>(obj, (n) => {
      got = n;
    })(el);
    expect(obj.current).toBe(el);
    expect(got).toBe(el);
  });

  it("Slot は子要素に props と ref を合成する", async () => {
    const user = userEvent.setup();
    const parent = vi.fn();
    const child = vi.fn();
    const ref = createRef<HTMLElement>();
    render(
      <Slot ref={ref} className="btn" onClick={parent} data-kind="link">
        <a href="#s" className="own" onClick={child}>
          リンク
        </a>
      </Slot>,
    );
    const a = screen.getByText("リンク");
    expect(a.tagName).toBe("A");
    expect(a.className).toBe("btn own");
    expect(a.getAttribute("data-kind")).toBe("link");
    expect(ref.current).toBe(a);
    await user.click(a);
    expect(parent).toHaveBeenCalledTimes(1);
    expect(child).toHaveBeenCalledTimes(1);
  });

  it("DataInteractive は hover / focus を data 属性で出す", async () => {
    const user = userEvent.setup();
    expect(
      interactiveDataAttrs({
        hover: true,
        focus: false,
        focusVisible: false,
        active: true,
        disabled: true,
      }),
    ).toEqual({
      "data-hover": undefined,
      "data-focus": undefined,
      "data-focus-visible": undefined,
      "data-active": undefined,
      "data-disabled": "",
    });
    render(
      <DataInteractive>
        <button type="button">押す</button>
      </DataInteractive>,
    );
    const b = screen.getByRole("button");
    await user.hover(b);
    expect(b.hasAttribute("data-hover")).toBe(true);
    await user.unhover(b);
    expect(b.hasAttribute("data-hover")).toBe(false);
    act(() => b.focus());
    expect(b.hasAttribute("data-focus")).toBe(true);
  });
});

describe("FocusTrap", () => {
  it("getFocusable は無効・tabindex=-1・hidden の中を除く", () => {
    const root = document.createElement("div");
    root.innerHTML = `<button id="a">a</button><button disabled>b</button><span tabindex="-1">c</span><div hidden><input /></div><a href="#">d</a><a>e</a>`;
    expect(getFocusable(root).map((el) => el.id || el.textContent)).toEqual([
      "a",
      "d",
    ]);
    const items = getFocusable(root);
    expect(wrapTarget(items, items[1], false)).toBe(items[0]);
    expect(wrapTarget(items, items[0], true)).toBe(items[1]);
    expect(wrapTarget(items, items[0], false)).toBeNull();
  });

  it("端で Tab / Shift+Tab を折り返し、解除するとフォーカスを戻す", () => {
    function Demo() {
      const [on, setOn] = useState(false);
      return (
        <>
          <button type="button" onClick={() => setOn((v) => !v)}>
            開く
          </button>
          <FocusTrap active={on}>
            <button type="button">一</button>
            <button type="button">二</button>
          </FocusTrap>
        </>
      );
    }
    render(<Demo />);
    const opener = screen.getByText("開く");
    act(() => opener.focus());
    fireEvent.click(opener);
    const first = screen.getByText("一");
    const last = screen.getByText("二");
    expect(document.activeElement).toBe(first);
    act(() => last.focus());
    fireEvent.keyDown(last, { key: "Tab" });
    expect(document.activeElement).toBe(first);
    fireEvent.keyDown(first, { key: "Tab", shiftKey: true });
    expect(document.activeElement).toBe(last);
    fireEvent.click(opener);
    expect(document.activeElement).toBe(opener);
  });
});

describe("ClickAwayListener", () => {
  it("isOutside は中の要素なら false", () => {
    const box = document.createElement("div");
    const inner = document.createElement("span");
    box.appendChild(inner);
    document.body.appendChild(box);
    expect(isOutside(inner, [box])).toBe(false);
    expect(isOutside(document.body, [box])).toBe(true);
    expect(isOutside(null, [box])).toBe(false);
    box.remove();
  });

  it("外側の pointerdown だけで呼ばれる（見張りは次のタスクから）", () => {
    vi.useFakeTimers();
    const away = vi.fn();
    render(
      <div>
        <button type="button">外</button>
        <ClickAwayListener onClickAway={away}>
          <div>
            <button type="button">中</button>
          </div>
        </ClickAwayListener>
      </div>,
    );
    fireEvent.pointerDown(screen.getByText("外"));
    expect(away).not.toHaveBeenCalled();
    act(() => void vi.advanceTimersByTime(1));
    fireEvent.pointerDown(screen.getByText("中"));
    expect(away).not.toHaveBeenCalled();
    fireEvent.pointerDown(screen.getByText("外"));
    expect(away).toHaveBeenCalledTimes(1);
  });
});

describe("Transition / Collapse", () => {
  it("状態ごとのスタイルとクラス", () => {
    expect(transitionStyle("fade", "pre-enter", 200).opacity).toBe(0);
    expect(transitionStyle("fade", "entering", 200)).toMatchObject({
      opacity: 1,
      transitionDuration: "200ms",
    });
    expect(transitionStyle("scale", "exiting", 150).transform).toBe(
      "scale(0.95)",
    );
    expect(
      transitionStyle(
        { in: { opacity: 0.5 }, out: { opacity: 0 } },
        "entered",
        1,
      ).opacity,
    ).toBe(0.5);
    const c = {
      enter: "e",
      enterFrom: "ef",
      enterTo: "et",
      leave: "l",
      leaveFrom: "lf",
      leaveTo: "lt",
    };
    expect(transitionClassName(c, "pre-enter")).toBe("e ef");
    expect(transitionClassName(c, "entering")).toBe("e et");
    expect(transitionClassName(c, "exiting")).toBe("l lt");
    expect(transitionClassName(c, "entered")).toBe("");
    expect(collapseDuration(0)).toBe(150);
    expect(collapseDuration(100000)).toBe(500);
  });

  it("mounted=false で出のアニメーション後に外し、onExited を呼ぶ", () => {
    fakeFrames();
    const exited = vi.fn();
    const entered = vi.fn();
    const ui = (mounted: boolean) => (
      <Transition
        mounted={mounted}
        duration={100}
        onExited={exited}
        onEntered={entered}
      >
        <div>中身</div>
      </Transition>
    );
    const { rerender } = render(ui(true));
    expect(screen.getByText("中身").style.opacity).toBe("1");
    rerender(ui(false));
    expect(screen.getByText("中身")).toBeTruthy();
    act(() => void vi.advanceTimersByTime(60));
    expect(screen.getByText("中身").style.opacity).toBe("0");
    act(() => void vi.advanceTimersByTime(200));
    expect(screen.queryByText("中身")).toBeNull();
    expect(exited).toHaveBeenCalledTimes(1);
    rerender(ui(true));
    act(() => void vi.advanceTimersByTime(300));
    expect(screen.getByText("中身").style.opacity).toBe("1");
    expect(entered).toHaveBeenCalledTimes(1);
  });

  it("prefers-reduced-motion では即座に切り替える", () => {
    vi.spyOn(window, "matchMedia").mockReturnValue({
      matches: true,
    } as MediaQueryList);
    const exited = vi.fn();
    const { rerender } = render(
      <Transition mounted duration={300} onExited={exited}>
        <div>即時</div>
      </Transition>,
    );
    rerender(
      <Transition mounted={false} duration={300} onExited={exited}>
        <div>即時</div>
      </Transition>,
    );
    expect(screen.queryByText("即時")).toBeNull();
    expect(exited).toHaveBeenCalledTimes(1);
  });

  it("Collapse は閉じると display:none と aria-hidden、開き終わると高さ指定を外す", () => {
    fakeFrames();
    const { rerender, container } = render(
      <Collapse in={false}>
        <p>本文</p>
      </Collapse>,
    );
    const box = container.firstElementChild as HTMLElement;
    expect(box.style.display).toBe("none");
    expect(box.getAttribute("aria-hidden")).toBe("true");
    rerender(
      <Collapse in>
        <p>本文</p>
      </Collapse>,
    );
    act(() => void vi.advanceTimersByTime(600));
    expect(box.style.display).toBe("");
    expect(box.style.height).toBe("");
    expect(box.hasAttribute("aria-hidden")).toBe(false);
  });
});

describe("ValidatedForm / FormMessage / ValidatorInput", () => {
  it("純粋関数", () => {
    expect(firstInvalidKey({ valueMissing: false, typeMismatch: true })).toBe(
      "typeMismatch",
    );
    expect(firstInvalidKey({})).toBeNull();
    expect(defaultMessage("tooShort", { minLength: 8 })).toBe(
      "8 文字以上で入力してください。",
    );
    expect(defaultMessage("typeMismatch", { type: "email" })).toContain(
      "メールアドレス",
    );
    const form = document.createElement("form");
    form.innerHTML = `<input name="a" value="1" /><input type="checkbox" name="t" value="x" checked /><input type="checkbox" name="t" value="y" checked />`;
    expect(collectValues(form)).toEqual({ a: "1", t: ["x", "y"] });
  });

  it("送信時に理由ごとの文言を出し、直すと送信できる", async () => {
    const user = userEvent.setup();
    const onSubmit = vi.fn();
    render(
      <ValidatedForm
        onSubmit={onSubmit}
        validate={{ code: (v) => (v === "NG" ? "使えないコードです。" : null) }}
      >
        <label htmlFor="n">名前</label>
        <input id="n" name="name" required />
        <FormMessage name="name" />
        <label htmlFor="m">メール</label>
        <input id="m" name="email" type="email" />
        <FormMessage name="email" match="typeMismatch">
          形式が違います
        </FormMessage>
        <label htmlFor="c">コード</label>
        <input id="c" name="code" />
        <FormMessage name="code" />
        <button type="submit">送信</button>
      </ValidatedForm>,
    );
    await user.type(screen.getByLabelText("メール"), "abc");
    await user.type(screen.getByLabelText("コード"), "NG");
    await user.click(screen.getByText("送信"));
    const name = screen.getByLabelText("名前");
    expect(screen.getByText("入力してください。")).toBeTruthy();
    expect(screen.getByText("形式が違います")).toBeTruthy();
    expect(screen.getByText("使えないコードです。")).toBeTruthy();
    expect(name.getAttribute("aria-invalid")).toBe("true");
    expect(name.getAttribute("aria-describedby")).toBe(
      screen.getByText("入力してください。").id,
    );
    expect(document.activeElement).toBe(name);
    expect(onSubmit).not.toHaveBeenCalled();

    await user.type(name, "山田");
    expect(screen.queryByText("入力してください。")).toBeNull();
    expect(name.hasAttribute("aria-invalid")).toBe(false);
    await user.clear(screen.getByLabelText("メール"));
    await user.type(screen.getByLabelText("メール"), "a@example.com");
    await user.clear(screen.getByLabelText("コード"));
    await user.type(screen.getByLabelText("コード"), "OK");
    await user.click(screen.getByText("送信"));
    await waitFor(() => expect(onSubmit).toHaveBeenCalledTimes(1));
    expect(onSubmit.mock.calls[0][0]).toEqual({
      name: "山田",
      email: "a@example.com",
      code: "OK",
    });
  });

  it("サーバーエラーを出し、その欄を書き換えると消す", async () => {
    const user = userEvent.setup();
    render(
      <ValidatedForm
        serverErrors={{
          email: "登録済みです。",
          _form: "保存できませんでした。",
        }}
      >
        <label htmlFor="e">メール</label>
        <input id="e" name="email" />
        <FormMessage name="email" />
        <FormMessage name="_form" />
      </ValidatedForm>,
    );
    expect(screen.getByText("登録済みです。")).toBeTruthy();
    expect(screen.getByRole("alert").textContent).toBe(
      "保存できませんでした。",
    );
    expect(screen.getByLabelText("メール").getAttribute("aria-invalid")).toBe(
      "true",
    );
    await user.type(screen.getByLabelText("メール"), "x");
    expect(screen.queryByText("登録済みです。")).toBeNull();
  });

  it("ValidatorInput は触った後だけ不正の表示とヒントを出す", async () => {
    const user = userEvent.setup();
    render(
      <>
        <label htmlFor="u">URL</label>
        <ValidatorInput id="u" type="url" required hint="URL を入力" />
        <button type="button">次</button>
      </>,
    );
    const input = screen.getByLabelText("URL");
    expect(input.hasAttribute("aria-invalid")).toBe(false);
    expect(screen.queryByText("URL を入力")).toBeNull();
    await user.type(input, "abc");
    expect(screen.queryByText("URL を入力")).toBeNull();
    await user.click(screen.getByText("次"));
    expect(input.getAttribute("aria-invalid")).toBe("true");
    expect(input.getAttribute("aria-describedby")).toBe(
      screen.getByText("URL を入力").id,
    );
    await user.clear(input);
    await user.type(input, "https://example.com");
    expect(input.hasAttribute("aria-invalid")).toBe(false);
  });
});

describe("CheckboxGroup", () => {
  const options = [
    { value: "a", label: "A" },
    { value: "b", label: "B" },
    { value: "c", label: "C", disabled: true },
  ];

  it("親の状態と一括切り替え（無効な子は変えない）", () => {
    expect(parentState([], options)).toBe("unchecked");
    expect(parentState(["a"], options)).toBe("mixed");
    expect(parentState(["a", "b"], options)).toBe("checked");
    expect(toggleAll(["c"], options)).toEqual(["a", "b", "c"]);
    expect(toggleAll(["b", "a", "c"], options)).toEqual(["c"]);
    expect(toggleOne(["b"], "a", options)).toEqual(["a", "b"]);
  });

  it("すべて選択と不確定表示", async () => {
    const user = userEvent.setup();
    const onChange = vi.fn();
    render(
      <CheckboxGroup label="通知" options={options} onChange={onChange} />,
    );
    expect(screen.getByRole("group", { name: "通知" })).toBeTruthy();
    const all = screen.getByLabelText(/すべて選択/) as HTMLInputElement;
    await user.click(screen.getByLabelText("A"));
    expect(all.indeterminate).toBe(true);
    expect(all.checked).toBe(false);
    await user.click(all);
    expect(onChange).toHaveBeenLastCalledWith(["a", "b"]);
    expect(all.checked).toBe(true);
    expect(all.indeterminate).toBe(false);
    expect((screen.getByLabelText("C") as HTMLInputElement).checked).toBe(
      false,
    );
    expect(all.getAttribute("aria-controls")?.split(" ")).toHaveLength(3);
  });
});

describe("Meter", () => {
  it("low / high / optimum で良し悪しを判定する", () => {
    expect(normalizeRange({ low: -5, high: 200 })).toEqual({
      min: 0,
      max: 100,
      low: 0,
      high: 100,
      optimum: 50,
    });
    // ストレージ: 少ないほど良い
    const disk = { low: 60, high: 85, optimum: 0 };
    expect(meterLevel(30, disk)).toBe("optimum");
    expect(meterLevel(70, disk)).toBe("suboptimum");
    expect(meterLevel(95, disk)).toBe("poor");
    expect(meterPercent(150, 0, 200)).toBe(75);
    expect(meterPercent(5, 10, 10)).toBe(0);
  });

  it("role=meter と値の属性", () => {
    render(
      <Meter
        label="容量"
        value={72}
        low={60}
        high={85}
        optimum={0}
        formatValue={(v) => `${v} GB`}
      />,
    );
    const m = screen.getByRole("meter", { name: "容量" });
    expect(m.getAttribute("aria-valuenow")).toBe("72");
    expect(m.getAttribute("aria-valuemax")).toBe("100");
    expect(m.getAttribute("aria-valuetext")).toBe("72 GB");
    expect(m.getAttribute("data-level")).toBe("suboptimum");
  });
});

describe("Autocomplete", () => {
  const items = ["Remix", "React", "Redux", "Preact"];

  it("絞り込みは前方一致が先、全角・カタカナも同一視", () => {
    expect(filterSuggestions(items, "re").map((i) => i.value)).toEqual([
      "Remix",
      "React",
      "Redux",
      "Preact",
    ]);
    expect(filterSuggestions(items, "act").map((i) => i.value)).toEqual([
      "React",
      "Preact",
    ]);
    expect(filterSuggestions(items, "ＲＥＡ").map((i) => i.value)).toEqual([
      "React",
      "Preact",
    ]);
    expect(normalizeText("トウキョウ")).toBe("とうきょう");
    expect(splitMatch("React", "ea")).toEqual(["R", "ea", "ct"]);
    expect(filterSuggestions(items, "", 2)).toHaveLength(2);
  });

  it("↓ と Enter で候補を入れ、候補にない文字もそのまま値になる", async () => {
    const user = userEvent.setup();
    const onChange = vi.fn();
    const onItemSelect = vi.fn();
    render(
      <Autocomplete
        label="ライブラリ"
        items={items}
        onChange={onChange}
        onItemSelect={onItemSelect}
      />,
    );
    const input = screen.getByRole("combobox", {
      name: "ライブラリ",
    }) as HTMLInputElement;
    expect(input.getAttribute("aria-autocomplete")).toBe("list");
    await user.type(input, "red");
    expect(input.getAttribute("aria-expanded")).toBe("true");
    expect(
      screen.getAllByRole("option").map((o: HTMLElement) => o.textContent),
    ).toEqual(["Redux"]);
    await user.keyboard("{ArrowDown}");
    expect(input.getAttribute("aria-activedescendant")).toBe(
      screen.getByRole("option").id,
    );
    await user.keyboard("{Enter}");
    expect(input.value).toBe("Redux");
    expect(onItemSelect).toHaveBeenCalledWith("Redux");
    expect(input.getAttribute("aria-expanded")).toBe("false");
    await user.clear(input);
    await user.type(input, "独自ライブラリ");
    expect(input.value).toBe("独自ライブラリ");
    expect(onChange).toHaveBeenLastCalledWith("独自ライブラリ");
    await user.keyboard("{Escape}");
    expect(input.value).toBe("独自ライブラリ");
    await user.keyboard("{Escape}");
    expect(input.value).toBe("");
  });
});

describe("Listbox", () => {
  const opts = [
    { value: "a", label: "Apple", group: "果物" },
    { value: "b", label: "Banana", group: "果物", disabled: true },
    { value: "c", label: "Cherry", group: "果物" },
    { value: "d", label: "Daikon", group: "野菜" },
  ];

  it("純粋関数（無効を飛ばす・先頭文字・まとまり・選択）", () => {
    expect(moveIndex(opts, 0, 1)).toBe(2);
    expect(moveIndex(opts, 3, 1)).toBe(3);
    expect(moveIndex(opts, -1, -1)).toBe(3);
    expect(edgeIndex(opts, "first")).toBe(0);
    expect(typeaheadIndex(opts, "c", 0)).toBe(2);
    expect(typeaheadIndex(opts, "b", 0)).toBe(-1);
    expect(typeaheadIndex(opts, "da", 0)).toBe(3);
    expect(groupOptions(opts).map((g) => [g.group, g.items.length])).toEqual([
      ["果物", 3],
      ["野菜", 1],
    ]);
    expect(nextSelection("single", ["a"], "c")).toEqual(["c"]);
    expect(nextSelection("single", ["a"], "a", true)).toEqual(["a"]);
    expect(nextSelection("multiple", ["a"], "c")).toEqual(["a", "c"]);
    expect(nextSelection("multiple", ["a", "c"], "a")).toEqual(["c"]);
  });

  it("単一選択は矢印で移ると選ばれ、見出しのまとまりを持つ", async () => {
    const user = userEvent.setup();
    const onChange = vi.fn();
    render(
      <Listbox
        label="食べ物"
        options={opts}
        defaultValue={["a"]}
        onChange={onChange}
      />,
    );
    const list = screen.getByRole("listbox", { name: "食べ物" });
    expect(screen.getByRole("group", { name: "果物" })).toBeTruthy();
    act(() => list.focus());
    expect(list.getAttribute("aria-activedescendant")).toBe(
      screen.getByRole("option", { name: /Apple/ }).id,
    );
    await user.keyboard("{ArrowDown}");
    expect(onChange).toHaveBeenLastCalledWith(["c"]);
    expect(
      screen
        .getByRole("option", { name: /Cherry/ })
        .getAttribute("aria-selected"),
    ).toBe("true");
    await user.keyboard("{End}");
    expect(onChange).toHaveBeenLastCalledWith(["d"]);
    await user.keyboard("a");
    expect(onChange).toHaveBeenLastCalledWith(["a"]);
  });

  it("複数選択は Space で切り替え、Ctrl+A で全選択", async () => {
    const user = userEvent.setup();
    const onChange = vi.fn();
    render(
      <Listbox
        aria-label="複数"
        selectionMode="multiple"
        options={opts}
        onChange={onChange}
      />,
    );
    const list = screen.getByRole("listbox", { name: "複数" });
    expect(list.getAttribute("aria-multiselectable")).toBe("true");
    act(() => list.focus());
    await user.keyboard(" ");
    expect(onChange).toHaveBeenLastCalledWith(["a"]);
    await user.keyboard("{ArrowDown} ");
    expect(onChange).toHaveBeenLastCalledWith(["a", "c"]);
    await user.keyboard("{Control>}a{/Control}");
    expect(onChange).toHaveBeenLastCalledWith(["a", "c", "d"]);
    await user.click(screen.getByRole("option", { name: /Daikon/ }));
    expect(onChange).toHaveBeenLastCalledWith(["a", "c"]);
  });
});

describe("IconButton / CloseButton / UnstyledButton", () => {
  it("名前とアイコンの aria-hidden、loading 中は押せない", () => {
    expect(iconButtonClasses("filled", "red", "lg")).toContain("bg-red-600");
    expect(iconButtonClasses("outline", "gray", "xs", "full")).toContain(
      "rounded-full",
    );
    const { rerender } = render(
      <IconButton aria-label="お気に入り">
        <svg data-testid="ic" />
      </IconButton>,
    );
    const b = screen.getByRole("button", {
      name: "お気に入り",
    }) as HTMLButtonElement;
    expect(b.type).toBe("button");
    expect(screen.getByTestId("ic").getAttribute("aria-hidden")).toBe("true");
    rerender(
      <IconButton aria-label="お気に入り" loading>
        <svg />
      </IconButton>,
    );
    expect(b.disabled).toBe(true);
    expect(b.getAttribute("aria-busy")).toBe("true");
  });

  it("CloseButton は既定で「閉じる」、UnstyledButton(div) は Enter / Space で押せる", async () => {
    const user = userEvent.setup();
    const onClick = vi.fn();
    render(
      <>
        <CloseButton />
        <UnstyledButton as="div" onClick={onClick}>
          カード
        </UnstyledButton>
      </>,
    );
    expect(screen.getByRole("button", { name: "閉じる" })).toBeTruthy();
    const card = screen.getByRole("button", { name: "カード" });
    expect(card.getAttribute("tabindex")).toBe("0");
    act(() => card.focus());
    await user.keyboard("{Enter}");
    await user.keyboard(" ");
    expect(onClick).toHaveBeenCalledTimes(2);
  });
});

describe("FileInput / FileButton", () => {
  it("表示用の整形", () => {
    expect(formatBytes(512)).toBe("512 B");
    expect(formatBytes(1536)).toBe("1.5 KB");
    expect(formatBytes(5 * 1024 * 1024)).toBe("5 MB");
    expect(
      formatFileNames([
        { name: "a.png" },
        { name: "b.png" },
        { name: "c.png" },
      ]),
    ).toBe("a.png, b.png 他 1 件");
    const { accepted, rejected } = splitBySize(
      [{ size: 10 }, { size: 100 }],
      50,
    );
    expect(accepted).toHaveLength(1);
    expect(rejected).toHaveLength(1);
  });

  it("選んだ名前を出し、× で解除できる", async () => {
    const user = userEvent.setup();
    const onChange = vi.fn();
    const { container } = render(
      <FileInput label="資料" onChange={onChange} />,
    );
    const native = container.querySelector(
      'input[type="file"]',
    ) as HTMLInputElement;
    const file = new File(["hello"], "報告書.pdf", { type: "application/pdf" });
    await user.upload(native, file);
    expect(onChange).toHaveBeenLastCalledWith([file]);
    expect(screen.getByRole("button", { name: /資料/ }).textContent).toContain(
      "報告書.pdf",
    );
    await user.click(screen.getByRole("button", { name: "選択を解除" }));
    expect(onChange).toHaveBeenLastCalledWith([]);
    expect(screen.getByRole("button", { name: /資料/ }).textContent).toContain(
      "ファイルを選択",
    );
  });

  it("FileButton は任意のボタンから選ばせる", async () => {
    const user = userEvent.setup();
    const onChange = vi.fn();
    const { container } = render(
      <FileButton onChange={onChange}>
        {(p) => (
          <button type="button" {...p}>
            画像を選ぶ
          </button>
        )}
      </FileButton>,
    );
    const native = container.querySelector(
      'input[type="file"]',
    ) as HTMLInputElement;
    const click = vi.spyOn(native, "click");
    await user.click(screen.getByText("画像を選ぶ"));
    expect(click).toHaveBeenCalled();
    const file = new File(["x"], "a.png", { type: "image/png" });
    await user.upload(native, file);
    expect(onChange).toHaveBeenCalledWith([file]);
  });
});

describe("DownloadTrigger", () => {
  it("ファイル名の整形と Blob 化", async () => {
    expect(sanitizeFileName('売上 2026/11:"最終".csv')).toBe(
      "売上 2026_11__最終_.csv",
    );
    expect(sanitizeFileName("...")).toBe("download");
    const blob = toBlob("abc", "text/csv", true);
    expect(blob.type).toBe("text/csv");
    expect(blob.size).toBe(6); // BOM(3 バイト) + abc
  });

  it("関数（非同期）から作って保存させる", async () => {
    const user = userEvent.setup();
    const create = vi.fn(() => "blob:test");
    const revoke = vi.fn();
    Object.assign(URL, { createObjectURL: create, revokeObjectURL: revoke });
    const click = vi
      .spyOn(HTMLAnchorElement.prototype, "click")
      .mockImplementation(() => {});
    const onDownloaded = vi.fn();
    let resolve: (v: string) => void = () => {};
    render(
      <DownloadTrigger
        data={() => new Promise<string>((r) => (resolve = r))}
        fileName="a/b.txt"
        onDownloaded={onDownloaded}
      >
        保存
      </DownloadTrigger>,
    );
    const button = screen.getByRole("button", {
      name: /保存/,
    }) as HTMLButtonElement;
    await user.click(button);
    expect(button.getAttribute("aria-busy")).toBe("true");
    expect(button.disabled).toBe(true);
    await act(async () => resolve("中身"));
    await waitFor(() => expect(onDownloaded).toHaveBeenCalledWith("a_b.txt"));
    expect(create).toHaveBeenCalledTimes(1);
    expect(click).toHaveBeenCalledTimes(1);
    expect(button.disabled).toBe(false);
  });
});

describe("Burger", () => {
  it("開くと上下の線が × になり、aria-expanded が変わる", async () => {
    expect(burgerHeight(24)).toBe(18);
    const open = burgerLines(true, 18, 2);
    expect(open.top.transform).toBe("translateY(8px) rotate(45deg)");
    expect(open.bottom.transform).toBe("translateY(-8px) rotate(-45deg)");
    expect(open.middle.opacity).toBe(0);
    expect(burgerLines(false, 18, 2).top.transform).toBe("none");
    function Demo() {
      const [o, setO] = useState(false);
      return (
        <Burger opened={o} onClick={() => setO(!o)} aria-controls="menu" />
      );
    }
    const user = userEvent.setup();
    render(<Demo />);
    const b = screen.getByRole("button", { name: "メニュー" });
    expect(b.getAttribute("aria-expanded")).toBe("false");
    await user.click(b);
    expect(b.getAttribute("aria-expanded")).toBe("true");
    expect(b.querySelector("[aria-hidden]")).toBeTruthy();
    expect(b.innerHTML).toContain("motion-reduce:!transition-none");
  });
});

describe("Spacer / Bleed / AbsoluteCenter / Wrap", () => {
  it("スタイル計算", () => {
    expect(toLength(4)).toBe("1rem");
    expect(toLength("10px")).toBe("10px");
    expect(spacerStyle({}).flex).toBe("1 1 0%");
    expect(spacerStyle({ y: 2 })).toMatchObject({
      height: "0.5rem",
      display: "block",
    });
    expect(bleedStyle({ inline: 4 })).toMatchObject({
      marginInlineStart: "calc(1rem * -1)",
      marginInlineEnd: "calc(1rem * -1)",
    });
    expect(bleedStyle({ inline: "full" }).marginInline).toBe(
      "calc(50% - 50vw)",
    );
    expect(absoluteCenterStyle("horizontal")).toMatchObject({
      left: "50%",
      top: undefined,
      transform: "translate(-50%, 0)",
    });
  });

  it("描画（Spacer は aria-hidden、Wrap は折り返し）", () => {
    const { container } = render(
      <div>
        <Spacer x={2} />
        <Bleed inline={4}>はみ出し</Bleed>
        <AbsoluteCenter>中央</AbsoluteCenter>
        <Wrap as="ul" gap={3}>
          <li>a</li>
        </Wrap>
      </div>,
    );
    expect(
      container.querySelector("[data-spacer]")?.getAttribute("aria-hidden"),
    ).toBe("true");
    expect(screen.getByText("中央").style.position).toBe("absolute");
    const ul = container.querySelector("ul") as HTMLElement;
    expect(ul.style.flexWrap).toBe("wrap");
    expect(ul.style.rowGap).toBe("0.75rem");
  });
});

describe("Show / For", () => {
  it("Show は when と fallback、関数の子に値を渡す", () => {
    expect(isShown(0)).toBe(false);
    const { rerender } = render(
      <Show when={null as { name: string } | null} fallback={<span>なし</span>}>
        {(v) => <span>{v.name}</span>}
      </Show>,
    );
    expect(screen.getByText("なし")).toBeTruthy();
    rerender(
      <Show
        when={{ name: "山田" } as { name: string } | null}
        fallback={<span>なし</span>}
      >
        {(v) => <span>{v.name}</span>}
      </Show>,
    );
    expect(screen.getByText("山田")).toBeTruthy();
  });

  it("For は要素ごとに描画し、空なら fallback", () => {
    const nodes = keyedItems(
      ["a", "b"],
      (s) => <i>{s}</i>,
      (s) => `k-${s}`,
    ) as { key: string }[];
    expect(nodes.map((n) => n.key)).toEqual(["k-a", "k-b"]);
    const { rerender, container } = render(
      <ul>
        <For each={["一", "二"]} fallback={<li>空</li>}>
          {(s, i) => (
            <li>
              {i}:{s}
            </li>
          )}
        </For>
      </ul>,
    );
    expect(container.textContent).toBe("0:一1:二");
    rerender(
      <ul>
        <For each={[] as string[]} fallback={<li>空</li>}>
          {(s) => <li>{s}</li>}
        </For>
      </ul>,
    );
    expect(container.textContent).toBe("空");
  });
});

describe("SkipNav", () => {
  it("押すと本文へフォーカスが移る", async () => {
    const user = userEvent.setup();
    render(
      <>
        <SkipNavLink contentId="main-x" />
        <nav>
          <a href="#n">メニュー</a>
        </nav>
        <SkipNavContent id="main-x" as="main">
          本文
        </SkipNavContent>
      </>,
    );
    const link = screen.getByRole("link", { name: "本文へスキップ" });
    expect(link.getAttribute("href")).toBe("#main-x");
    expect(link.className).toContain("sr-only");
    await user.click(link);
    const main = screen.getByRole("main");
    expect(document.activeElement).toBe(main);
    expect(main.getAttribute("tabindex")).toBe("-1");
  });
});

describe("LinkBox / LinkOverlay", () => {
  it("見出しのリンクがカード全体を覆い、中のボタンも押せる", async () => {
    const user = userEvent.setup();
    const onSave = vi.fn();
    const { container } = render(
      <LinkBox as="article">
        <h3>
          <LinkOverlay href="#post" isExternal>
            記事タイトル
          </LinkOverlay>
        </h3>
        <button type="button" onClick={onSave}>
          保存
        </button>
      </LinkBox>,
    );
    const link = screen.getByRole("link", { name: "記事タイトル" });
    expect(link.hasAttribute("data-link-overlay")).toBe(true);
    expect(link.getAttribute("target")).toBe("_blank");
    expect(link.getAttribute("rel")).toBe("noopener noreferrer");
    expect(container.querySelector("article")?.className).toContain("relative");
    expect(container.querySelector("style")?.textContent).toContain(
      "[data-link-overlay]::before",
    );
    await user.click(screen.getByText("保存"));
    expect(onSave).toHaveBeenCalledTimes(1);
  });
});

describe("Indicator / Ribbon", () => {
  it("件数の整形・表示判定・位置", () => {
    expect(formatCount(120, 99)).toBe("99+");
    expect(formatCount(7)).toBe("7");
    expect(shouldShowIndicator({ count: 0 })).toBe(false);
    expect(shouldShowIndicator({ count: 0, showZero: true })).toBe(true);
    expect(shouldShowIndicator({ dot: true, disabled: true })).toBe(false);
    expect(indicatorPosition("top-end", 4)).toMatchObject({
      top: 4,
      insetInlineEnd: 4,
      transform: "translate(50%, -50%)",
    });
    expect(indicatorPosition("middle-center")).toMatchObject({
      top: "50%",
      left: "50%",
    });
  });

  it("0 は隠し、数字は aria-hidden で読み上げは label", () => {
    const { rerender, container } = render(
      <Indicator count={0} label="未読 0 件">
        <span>ベル</span>
      </Indicator>,
    );
    expect(container.querySelector("[data-indicator]")).toBeNull();
    rerender(
      <Indicator count={150} label="未読 99 件以上" processing>
        <span>ベル</span>
      </Indicator>,
    );
    const badge = container.querySelector("[data-indicator]") as HTMLElement;
    expect(badge.getAttribute("aria-hidden")).toBe("true");
    expect(badge.textContent).toBe("99+");
    expect(badge.innerHTML).toContain("motion-reduce:hidden");
    expect(screen.getByText("未読 99 件以上").className).toBe("sr-only");
    render(
      <Ribbon text="おすすめ">
        <div>カード</div>
      </Ribbon>,
    );
    expect(screen.getByText("おすすめ")).toBeTruthy();
  });
});

describe("StatusDot", () => {
  it("既定ラベルと、点の aria-hidden・ラベルの sr-only", () => {
    expect(statusMeta("away").label).toBe("離席中");
    const { container } = render(
      <>
        <StatusDot status="online" pulse />
        <StatusDot status="busy" hideLabel />
      </>,
    );
    expect(screen.getByText("オンライン")).toBeTruthy();
    expect(screen.getByText("取り込み中").className).toBe("sr-only");
    const dots = container.querySelectorAll(
      '[data-status] > [aria-hidden="true"]',
    );
    expect(dots).toHaveLength(2);
    expect(container.innerHTML).toContain("motion-reduce:hidden");
  });
});

describe("ToggleTip", () => {
  it("閉じる条件", () => {
    const root = document.createElement("div");
    const inside = document.createElement("span");
    root.appendChild(inside);
    expect(shouldCloseToggleTip({ type: "keydown", key: "Escape" }, root)).toBe(
      true,
    );
    expect(shouldCloseToggleTip({ type: "keydown", key: "a" }, root)).toBe(
      false,
    );
    expect(
      shouldCloseToggleTip({ type: "pointerdown", target: inside }, root),
    ).toBe(false);
    expect(
      shouldCloseToggleTip(
        { type: "pointerdown", target: document.body },
        root,
      ),
    ).toBe(true);
  });

  it("押すと開いて live 領域に入り、Esc でボタンへ戻る・外側で閉じる", async () => {
    const user = userEvent.setup();
    render(
      <>
        <ToggleTip label="上限について" content="上限に達すると停止します" />
        <p>外側</p>
      </>,
    );
    const button = screen.getByRole("button", { name: "上限について" });
    const region = screen.getByRole("status");
    expect(region.getAttribute("aria-live")).toBe("polite");
    expect(button.getAttribute("aria-controls")).toBe(region.id);
    expect(region.textContent).toBe("");
    await user.click(button);
    expect(button.getAttribute("aria-expanded")).toBe("true");
    expect(region.textContent).toBe("上限に達すると停止します");
    await user.keyboard("{Escape}");
    expect(region.textContent).toBe("");
    expect(document.activeElement).toBe(button);
    await user.click(button);
    expect(region.textContent).not.toBe("");
    await user.click(screen.getByText("外側"));
    expect(button.getAttribute("aria-expanded")).toBe("false");
  });
});

describe("Overlay", () => {
  it("色の計算とスクロールロックの入れ子", () => {
    expect(overlayColor("#000", 0.5)).toBe("rgba(0, 0, 0, 0.5)");
    expect(overlayColor("#ff8800", 2)).toBe("rgba(255, 136, 0, 1)");
    expect(overlayColor("red", 0.25)).toBe(
      "color-mix(in srgb, red 25%, transparent)",
    );
    document.body.style.overflow = "auto";
    const a = lockBodyScroll();
    const b = lockBodyScroll();
    expect(document.body.style.overflow).toBe("hidden");
    a();
    a();
    expect(document.body.style.overflow).toBe("hidden");
    b();
    expect(document.body.style.overflow).toBe("auto");
    document.body.style.overflow = "";
  });

  it("幕そのものを押したときだけ閉じ、fixed ならスクロールを止める", async () => {
    const user = userEvent.setup();
    const onClose = vi.fn();
    const { container, unmount } = render(
      <Overlay fixed onClose={onClose}>
        <button type="button">中身</button>
      </Overlay>,
    );
    const overlay = container.querySelector("[data-overlay]") as HTMLElement;
    expect(overlay.className).toContain("fixed");
    expect(document.body.style.overflow).toBe("hidden");
    await user.click(screen.getByText("中身"));
    expect(onClose).not.toHaveBeenCalled();
    await user.click(overlay);
    expect(onClose).toHaveBeenCalledTimes(1);
    unmount();
    expect(document.body.style.overflow).toBe("");
    const { container: c2 } = render(<Overlay />);
    expect(
      c2.querySelector("[data-overlay]")?.getAttribute("aria-hidden"),
    ).toBe("true");
  });
});

describe("Paper", () => {
  it("影・枠線・角丸のクラス", () => {
    expect(shadowFromElevation(0)).toBe("none");
    expect(shadowFromElevation(1)).toBe("xs");
    expect(shadowFromElevation(8)).toBe("lg");
    expect(shadowFromElevation(24)).toBe("xl");
    const outlined = paperClasses({ variant: "outlined" });
    expect(outlined).toContain("shadow-none");
    expect(outlined).toContain("border");
    const both = paperClasses({
      shadow: "md",
      withBorder: true,
      radius: "xl",
      padding: "lg",
    });
    expect(both.split(" ")).toEqual(
      expect.arrayContaining(["shadow-md", "border", "rounded-2xl", "p-6"]),
    );
    render(
      <Paper as="section" aria-label="面" shadow={4}>
        中身
      </Paper>,
    );
    const el = screen.getByRole("region", { name: "面" });
    expect(el.className).toContain("shadow-md");
  });
});

describe("ThemeIcon", () => {
  it("variant ごとのスタイルと、label の有無で role / aria-hidden", () => {
    expect(themeIconStyle("filled", "rose").background).toBe("#e11d48");
    expect(
      themeIconStyle("gradient", "indigo", {
        from: "#000",
        to: "#fff",
        deg: 135,
      }).backgroundImage,
    ).toBe("linear-gradient(135deg, #000, #fff)");
    expect(String(themeIconStyle("outline").boxShadow)).toContain("inset");
    const { container } = render(
      <>
        <ThemeIcon>
          <svg />
        </ThemeIcon>
        <ThemeIcon label="高速" variant="light">
          <svg />
        </ThemeIcon>
      </>,
    );
    expect(
      container
        .querySelector('[data-variant="filled"]')
        ?.getAttribute("aria-hidden"),
    ).toBe("true");
    expect(screen.getByRole("img", { name: "高速" })).toBeTruthy();
  });
});
